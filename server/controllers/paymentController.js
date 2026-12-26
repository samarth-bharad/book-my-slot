import Razorpay from 'razorpay'
import dotenv from 'dotenv'
import { pool } from '../config/db.js'
import crypto from 'crypto'

dotenv.config()

let cachedRazorpayClient = null
let cachedKeyPair = null
let customRazorpayClientForTesting = null

/**
 * Allows automated tests to inject a mock Razorpay client without external network calls.
 * Pass null to restore normal Razorpay SDK behavior.
 */
export function setRazorpayClientForTesting(client) {
  customRazorpayClientForTesting = client
}

function getRazorpayClient() {
  if (customRazorpayClientForTesting) {
    return customRazorpayClientForTesting
  }

  const keyId = process.env.RAZORPAY_KEY_ID?.trim()
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim()

  if (!keyId || !keySecret) {
    return null
  }

  const keyPair = `${keyId}:${keySecret}`
  if (!cachedRazorpayClient || cachedKeyPair !== keyPair) {
    cachedRazorpayClient = new Razorpay({
      key_id: keyId,
      key_secret: keySecret,
    })
    cachedKeyPair = keyPair
  }

  return cachedRazorpayClient
}

function isValidHexDigest(value) {
  return typeof value === 'string' && /^[a-f0-9]{64}$/i.test(value.trim())
}

function verifyHmacSha256(payload, secret, suppliedSignature) {
  if (!secret || !isValidHexDigest(suppliedSignature)) {
    return false
  }

  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('hex')

  const suppliedBuf = Buffer.from(suppliedSignature.trim(), 'hex')
  const expectedBuf = Buffer.from(expectedHex, 'hex')

  return (
    suppliedBuf.length === expectedBuf.length &&
    crypto.timingSafeEqual(suppliedBuf, expectedBuf)
  )
}

/**
 * Cancels an unpaid pending booking, marks pending payments failed,
 * and releases held turf_slots back to 'available'.
 */
async function cancelPendingBookingHold(connection, bookingId, reason) {
  await connection.query(
    `UPDATE bookings
     SET booking_status = 'cancelled',
         cancellation_reason = COALESCE(cancellation_reason, ?),
         cancelled_at = COALESCE(cancelled_at, NOW()),
         hold_expires_at = NULL,
         updated_at = NOW()
     WHERE id = ? AND booking_status = 'pending'`,
    [reason, bookingId]
  )

  await connection.query(
    `UPDATE payments
     SET status = 'failed',
         failure_reason = COALESCE(failure_reason, ?),
         updated_at = NOW()
     WHERE booking_id = ? AND status = 'pending'`,
    [reason, bookingId]
  )

  await connection.query(
    `UPDATE turf_slots
     SET status = 'available',
         hold_expires_at = NULL,
         locked_by_user_id = NULL,
         booking_id = NULL,
         updated_at = NOW()
     WHERE booking_id = ? AND status = 'hold'`,
    [bookingId]
  )
}

/**
 * Atomically marks payment succeeded, confirms booking, and locks turf slots as booked.
 */
async function confirmBookingAndSlots(
  connection,
  { bookingId, paymentId, razorpayPaymentId, razorpaySignature = null }
) {
  await connection.query(
    `UPDATE payments
     SET status = 'success',
         razorpay_payment_id = COALESCE(?, razorpay_payment_id),
         razorpay_signature = COALESCE(?, razorpay_signature),
         paid_at = COALESCE(paid_at, NOW()),
         failure_reason = NULL,
         updated_at = NOW()
     WHERE id = ?`,
    [razorpayPaymentId || null, razorpaySignature, paymentId]
  )

  await connection.query(
    `UPDATE bookings
     SET booking_status = 'confirmed',
         hold_expires_at = NULL,
         updated_at = NOW()
     WHERE id = ?`,
    [bookingId]
  )

  await connection.query(
    `UPDATE turf_slots
     SET status = 'booked',
         hold_expires_at = NULL,
         updated_at = NOW()
     WHERE booking_id = ? AND status = 'hold'`,
    [bookingId]
  )
}

/**
 * POST /api/payments/create-order/:bookingId
 * Create (or safely reuse) a Razorpay order for an active pending booking.
 */
export async function createPaymentOrder(req, res) {
  const connection = await pool.getConnection()
  let inTransaction = false

  try {
    const razorpay = getRazorpayClient()
    const keyId = process.env.RAZORPAY_KEY_ID?.trim()

    if (!razorpay || !keyId) {
      return res.status(503).json({
        status: 'error',
        message: 'Razorpay payment service is not configured on the server.',
      })
    }

    const userId = req.user.id
    const bookingId = Number(req.params.bookingId)

    if (!Number.isInteger(bookingId) || bookingId <= 0) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid booking ID.',
      })
    }

    await connection.beginTransaction()
    inTransaction = true

    // Lock the booking belonging to the authenticated customer
    const [bookings] = await connection.query(
      `SELECT id, user_id, total_amount, booking_status, hold_expires_at,
              (hold_expires_at IS NOT NULL AND hold_expires_at > NOW()) AS hold_active
       FROM bookings
       WHERE id = ? AND user_id = ?
       FOR UPDATE`,
      [bookingId, userId]
    )

    if (bookings.length === 0) {
      await connection.rollback()
      return res.status(404).json({
        status: 'error',
        message: 'Booking not found.',
      })
    }

    const booking = bookings[0]

    if (booking.booking_status === 'confirmed' || booking.booking_status === 'completed') {
      await connection.rollback()
      return res.status(400).json({
        status: 'error',
        message: 'This booking is already confirmed.',
      })
    }

    if (booking.booking_status !== 'pending') {
      await connection.rollback()
      return res.status(400).json({
        status: 'error',
        message: 'This booking is not awaiting payment.',
      })
    }

    // Verify 10-minute hold is still active; release if expired
    if (!booking.hold_active) {
      await cancelPendingBookingHold(
        connection,
        bookingId,
        'Booking hold expired before payment order creation.'
      )
      await connection.commit()
      return res.status(400).json({
        status: 'error',
        code: 'HOLD_EXPIRED',
        message: 'Booking hold has expired. Please select slots and book again.',
      })
    }

    // Check existing payment records for this booking to prevent duplicate orders
    const [existingPayments] = await connection.query(
      `SELECT id, amount, currency, gateway, razorpay_order_id, status
       FROM payments
       WHERE booking_id = ?
       ORDER BY id DESC
       FOR UPDATE`,
      [bookingId]
    )

    const paidPayment = existingPayments.find((p) => p.status === 'success')
    if (paidPayment) {
      await connection.rollback()
      return res.status(409).json({
        status: 'error',
        message: 'Payment has already been completed for this booking.',
      })
    }

    const amountPaise = Math.round(Number(booking.total_amount) * 100)
    if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
      await connection.rollback()
      return res.status(400).json({
        status: 'error',
        message: 'Invalid booking amount.',
      })
    }

    // Idempotently reuse an existing active pending Razorpay order
    const reusableOrder = existingPayments.find(
      (p) =>
        p.status === 'pending' &&
        p.gateway === 'razorpay' &&
        p.razorpay_order_id &&
        Number(p.amount) === Number(booking.total_amount)
    )

    if (reusableOrder) {
      await connection.commit()
      return res.status(200).json({
        status: 'success',
        reused: true,
        message: 'Existing payment order retrieved.',
        order: {
          id: reusableOrder.razorpay_order_id,
          amount: amountPaise,
          currency: reusableOrder.currency || 'INR',
        },
        key_id: keyId,
        booking_id: bookingId,
        hold_expires_at: booking.hold_expires_at,
      })
    }

    // Create new Razorpay order with unique receipt per attempt
    const order = await razorpay.orders.create({
      amount: amountPaise,
      currency: 'INR',
      receipt: `booking_${bookingId}_${Date.now()}`,
      notes: {
        booking_id: String(bookingId),
        user_id: String(userId),
      },
    })

    await connection.query(
      `INSERT INTO payments
       (booking_id, user_id, amount, currency, gateway, razorpay_order_id, status)
       VALUES (?, ?, ?, 'INR', 'razorpay', ?, 'pending')`,
      [bookingId, userId, booking.total_amount, order.id]
    )

    await connection.commit()

    return res.status(201).json({
      status: 'success',
      reused: false,
      message: 'Payment order created successfully.',
      order: {
        id: order.id,
        amount: order.amount,
        currency: order.currency,
      },
      key_id: keyId,
      booking_id: bookingId,
      hold_expires_at: booking.hold_expires_at,
    })
  } catch (error) {
    if (inTransaction) {
      try {
        await connection.rollback()
      } catch {}
    }
    console.error('[Create Payment Order Error]:', error)

    return res.status(500).json({
      status: 'error',
      message: 'Unable to create payment order.',
    })
  } finally {
    connection.release()
  }
}

/**
 * POST /api/payments/verify
 * Verify Razorpay Checkout payment HMAC-SHA256 signature and confirm booking.
 */
export async function verifyPayment(req, res) {
  const connection = await pool.getConnection()
  let inTransaction = false

  try {
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim()
    if (!keySecret) {
      return res.status(503).json({
        status: 'error',
        message: 'Razorpay payment service is not configured on the server.',
      })
    }

    const userId = req.user.id
    const {
      booking_id,
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    } = req.body

    if (
      !booking_id ||
      typeof razorpay_order_id !== 'string' ||
      !razorpay_order_id.trim() ||
      typeof razorpay_payment_id !== 'string' ||
      !razorpay_payment_id.trim() ||
      typeof razorpay_signature !== 'string' ||
      !razorpay_signature.trim()
    ) {
      return res.status(400).json({
        status: 'error',
        message: 'Missing payment verification details.',
      })
    }

    const bookingId = Number(booking_id)
    if (!Number.isInteger(bookingId) || bookingId <= 0) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid booking ID.',
      })
    }

    const cleanOrderId = razorpay_order_id.trim()
    const cleanPaymentId = razorpay_payment_id.trim()
    const cleanSignature = razorpay_signature.trim()

    if (
      !verifyHmacSha256(
        `${cleanOrderId}|${cleanPaymentId}`,
        keySecret,
        cleanSignature
      )
    ) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid payment signature.',
      })
    }

    await connection.beginTransaction()
    inTransaction = true

    const [payments] = await connection.query(
      `SELECT * FROM payments
       WHERE booking_id = ? AND user_id = ? AND razorpay_order_id = ?
       FOR UPDATE`,
      [bookingId, userId, cleanOrderId]
    )

    if (payments.length === 0) {
      await connection.rollback()
      return res.status(404).json({
        status: 'error',
        message: 'Payment order not found.',
      })
    }

    const payment = payments[0]

    if (payment.status === 'success') {
      await connection.commit()
      return res.json({
        status: 'success',
        idempotent: true,
        message: 'Payment was already verified.',
        booking_id: bookingId,
      })
    }

    const [bookings] = await connection.query(
      `SELECT *, (hold_expires_at IS NOT NULL AND hold_expires_at > NOW()) AS hold_active
       FROM bookings
       WHERE id = ? AND user_id = ?
       FOR UPDATE`,
      [bookingId, userId]
    )

    if (bookings.length === 0) {
      await connection.rollback()
      return res.status(404).json({
        status: 'error',
        message: 'Booking not found.',
      })
    }

    const booking = bookings[0]

    if (booking.booking_status !== 'pending') {
      await connection.rollback()
      return res.status(400).json({
        status: 'error',
        message: 'Booking cannot be confirmed.',
      })
    }

    if (!booking.hold_active) {
      await connection.rollback()
      return res.status(400).json({
        status: 'error',
        code: 'HOLD_EXPIRED',
        message: 'Booking hold expired. Payment needs reconciliation.',
      })
    }

    const [slotRows] = await connection.query(
      `SELECT id FROM turf_slots
       WHERE booking_id = ?
         AND status = 'hold'
         AND hold_expires_at > NOW()
       FOR UPDATE`,
      [bookingId]
    )

    if (slotRows.length === 0) {
      await connection.rollback()
      return res.status(409).json({
        status: 'error',
        message: 'Booking slots are no longer held.',
      })
    }

    if (Number(payment.amount) !== Number(booking.total_amount)) {
      await connection.rollback()
      return res.status(400).json({
        status: 'error',
        message: 'Payment amount mismatch.',
      })
    }

    await confirmBookingAndSlots(connection, {
      bookingId,
      paymentId: payment.id,
      razorpayPaymentId: cleanPaymentId,
      razorpaySignature: cleanSignature,
    })

    await connection.commit()

    return res.json({
      status: 'success',
      message: 'Payment verified and booking confirmed.',
      booking_id: bookingId,
    })
  } catch (error) {
    if (inTransaction) {
      try {
        await connection.rollback()
      } catch {}
    }
    console.error('[Verify Payment Error]:', error)

    return res.status(500).json({
      status: 'error',
      message: 'Payment verification failed.',
    })
  } finally {
    connection.release()
  }
}

/**
 * POST /api/payments/failure
 * Protected (Customer): Records failed/cancelled Checkout attempt and safely releases the hold.
 */
export async function handlePaymentFailure(req, res) {
  const connection = await pool.getConnection()
  let inTransaction = false

  try {
    const userId = req.user.id
    const {
      booking_id,
      razorpay_order_id,
      razorpay_payment_id,
      reason,
      error_description,
      release_hold = true,
    } = req.body

    const bookingId = Number(booking_id)
    if (!Number.isInteger(bookingId) || bookingId <= 0) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid booking ID.',
      })
    }

    const rawReason = error_description || reason || 'Payment failed or cancelled by customer.'
    const sanitizedReason = String(rawReason).trim().slice(0, 250)
    const cleanOrderId = typeof razorpay_order_id === 'string' ? razorpay_order_id.trim() : null
    const cleanPaymentId =
      typeof razorpay_payment_id === 'string' ? razorpay_payment_id.trim() : null

    await connection.beginTransaction()
    inTransaction = true

    const [bookings] = await connection.query(
      `SELECT id, user_id, booking_status
       FROM bookings
       WHERE id = ? AND user_id = ?
       FOR UPDATE`,
      [bookingId, userId]
    )

    if (bookings.length === 0) {
      await connection.rollback()
      return res.status(404).json({
        status: 'error',
        message: 'Booking not found.',
      })
    }

    const booking = bookings[0]

    if (booking.booking_status === 'confirmed' || booking.booking_status === 'completed') {
      await connection.rollback()
      return res.status(400).json({
        status: 'error',
        message: 'Confirmed bookings cannot be marked as failed.',
      })
    }

    if (cleanOrderId) {
      await connection.query(
        `UPDATE payments
         SET status = CASE WHEN status = 'success' THEN 'success' ELSE 'failed' END,
             razorpay_payment_id = COALESCE(?, razorpay_payment_id),
             failure_reason = CASE WHEN status = 'success' THEN failure_reason ELSE ? END,
             updated_at = NOW()
         WHERE booking_id = ? AND user_id = ? AND razorpay_order_id = ?`,
        [cleanPaymentId, sanitizedReason, bookingId, userId, cleanOrderId]
      )
    } else {
      await connection.query(
        `UPDATE payments
         SET status = 'failed',
             razorpay_payment_id = COALESCE(?, razorpay_payment_id),
             failure_reason = ?,
             updated_at = NOW()
         WHERE booking_id = ? AND user_id = ? AND status = 'pending'`,
        [cleanPaymentId, sanitizedReason, bookingId, userId]
      )
    }

    if (booking.booking_status === 'cancelled') {
      await connection.query(
        `UPDATE turf_slots
         SET status = 'available',
             hold_expires_at = NULL,
             locked_by_user_id = NULL,
             booking_id = NULL,
             updated_at = NOW()
         WHERE booking_id = ? AND status = 'hold'`,
        [bookingId]
      )
      await connection.commit()
      return res.status(200).json({
        status: 'success',
        booking_id: bookingId,
        booking_status: 'cancelled',
        hold_released: true,
        message: 'Booking was already cancelled and slots are released.',
      })
    }

    if (release_hold !== false) {
      await cancelPendingBookingHold(connection, bookingId, sanitizedReason)
      await connection.commit()
      return res.status(200).json({
        status: 'success',
        booking_id: bookingId,
        booking_status: 'cancelled',
        hold_released: true,
        message: 'Payment failed/cancelled and reserved slots have been released.',
      })
    }

    await connection.commit()
    return res.status(200).json({
      status: 'success',
      booking_id: bookingId,
      booking_status: 'pending',
      hold_released: false,
      message: 'Payment attempt recorded as failed; temporary hold remains active until expiry.',
    })
  } catch (error) {
    if (inTransaction) {
      try {
        await connection.rollback()
      } catch {}
    }
    console.error('[Payment Failure Handler Error]:', error)
    return res.status(500).json({
      status: 'error',
      message: 'Failed to process payment failure update.',
    })
  } finally {
    connection.release()
  }
}

/**
 * POST /api/payments/webhook
 * Public (Razorpay Signed Webhook): Handles payment.captured and payment.failed idempotently.
 * Expects raw JSON Buffer via express.raw({ type: 'application/json' }).
 */
export async function handleRazorpayWebhook(req, res) {
  const connection = await pool.getConnection()
  let inTransaction = false

  try {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim()
    if (!webhookSecret) {
      return res.status(503).json({
        status: 'error',
        message: 'Razorpay webhook secret is not configured on the server.',
      })
    }

    const signature = req.headers['x-razorpay-signature']
    let rawBodyBuffer = null
    if (Buffer.isBuffer(req.body)) {
      rawBodyBuffer = req.body
    } else if (typeof req.body === 'string') {
      rawBodyBuffer = Buffer.from(req.body, 'utf8')
    }

    if (!rawBodyBuffer || rawBodyBuffer.length === 0) {
      return res.status(400).json({
        status: 'error',
        message: 'Webhook raw payload is missing.',
      })
    }

    if (!verifyHmacSha256(rawBodyBuffer, webhookSecret, signature)) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid webhook signature.',
      })
    }

    let payload
    try {
      payload = JSON.parse(rawBodyBuffer.toString('utf8'))
    } catch {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid webhook JSON payload.',
      })
    }

    const event = payload?.event
    const paymentEntity = payload?.payload?.payment?.entity
    const orderId =
      typeof paymentEntity?.order_id === 'string' ? paymentEntity.order_id.trim() : null
    const razorpayPaymentId =
      typeof paymentEntity?.id === 'string' ? paymentEntity.id.trim() : null

    if (event !== 'payment.captured' && event !== 'payment.failed') {
      return res.status(200).json({
        status: 'ignored',
        message: `Unhandled webhook event: ${event || 'unknown'}`,
      })
    }

    if (!orderId) {
      return res.status(200).json({
        status: 'ignored',
        message: 'Webhook payment entity missing order_id.',
      })
    }

    await connection.beginTransaction()
    inTransaction = true

    const [payments] = await connection.query(
      `SELECT * FROM payments
       WHERE razorpay_order_id = ?
       FOR UPDATE`,
      [orderId]
    )

    if (payments.length === 0) {
      await connection.commit()
      return res.status(200).json({
        status: 'ignored',
        message: 'Payment order not found in Book My Slot.',
      })
    }

    const payment = payments[0]

    const [bookings] = await connection.query(
      `SELECT *, (hold_expires_at IS NOT NULL AND hold_expires_at > NOW()) AS hold_active
       FROM bookings
       WHERE id = ?
       FOR UPDATE`,
      [payment.booking_id]
    )

    if (bookings.length === 0) {
      await connection.rollback()
      return res.status(404).json({
        status: 'error',
        message: 'Associated booking not found.',
      })
    }

    const booking = bookings[0]

    if (event === 'payment.captured') {
      // Idempotency check
      if (payment.status === 'success') {
        await connection.commit()
        return res.status(200).json({
          status: 'success',
          idempotent: true,
          message: 'Payment capture already processed.',
        })
      }

      const expectedPaise = Math.round(Number(booking.total_amount) * 100)
      if (
        paymentEntity.amount !== undefined &&
        Number(paymentEntity.amount) !== expectedPaise
      ) {
        await connection.rollback()
        return res.status(400).json({
          status: 'error',
          message: 'Captured webhook amount mismatch.',
        })
      }

      // Guard against duplicate capture if another payment already confirmed this booking
      const [otherSucceeded] = await connection.query(
        `SELECT id FROM payments
         WHERE booking_id = ? AND status = 'success' AND id <> ?`,
        [booking.id, payment.id]
      )
      if (otherSucceeded.length > 0 || booking.booking_status === 'confirmed') {
        await connection.commit()
        return res.status(200).json({
          status: 'success',
          idempotent: true,
          message: 'Booking was already confirmed by another verified payment.',
        })
      }

      if (booking.booking_status === 'cancelled' || !booking.hold_active) {
        // Hold expired or booking cancelled before capture arrived; record capture safely without double-booking
        await connection.query(
          `UPDATE payments
           SET status = 'success',
               razorpay_payment_id = COALESCE(?, razorpay_payment_id),
               paid_at = COALESCE(paid_at, NOW()),
               failure_reason = 'Captured after booking hold expired or cancelled; reconciliation/refund required.',
               updated_at = NOW()
           WHERE id = ?`,
          [razorpayPaymentId, payment.id]
        )
        await connection.commit()
        return res.status(200).json({
          status: 'success',
          reconciled: false,
          message: 'Payment captured after hold expiry; flagged for reconciliation.',
        })
      }

      await confirmBookingAndSlots(connection, {
        bookingId: booking.id,
        paymentId: payment.id,
        razorpayPaymentId,
      })

      await connection.commit()
      return res.status(200).json({
        status: 'success',
        booking_id: booking.id,
        message: 'Payment captured and booking confirmed via webhook.',
      })
    }

    // event === 'payment.failed'
    if (payment.status === 'success' || booking.booking_status === 'confirmed') {
      await connection.commit()
      return res.status(200).json({
        status: 'success',
        idempotent: true,
        message: 'Booking already confirmed; ignoring failure webhook.',
      })
    }

    const failReason = String(
      paymentEntity?.error_description ||
        paymentEntity?.error_reason ||
        'Payment failed at Razorpay gateway.'
    )
      .trim()
      .slice(0, 250)

    if (payment.status !== 'failed') {
      await connection.query(
        `UPDATE payments
         SET status = 'failed',
             razorpay_payment_id = COALESCE(?, razorpay_payment_id),
             failure_reason = ?,
             updated_at = NOW()
         WHERE id = ?`,
        [razorpayPaymentId, failReason, payment.id]
      )
    }

    // Release hold immediately if hold is already expired; active holds can still be retried until expiry
    if (booking.booking_status === 'pending' && !booking.hold_active) {
      await cancelPendingBookingHold(connection, booking.id, failReason)
    }

    await connection.commit()
    return res.status(200).json({
      status: 'success',
      idempotent: payment.status === 'failed',
      message: 'Payment failed webhook processed.',
    })
  } catch (error) {
    if (inTransaction) {
      try {
        await connection.rollback()
      } catch {}
    }
    console.error('[Razorpay Webhook Error]:', error)
    return res.status(500).json({
      status: 'error',
      message: 'Webhook processing failed.',
    })
  } finally {
    connection.release()
  }
}
