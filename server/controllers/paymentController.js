import Razorpay from 'razorpay'
import dotenv from 'dotenv'
import { pool } from '../config/db.js'
import crypto from 'crypto'

dotenv.config()

// Initialize Razorpay using server-side credentials
const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
})

/**
 * Create Razorpay order for an existing pending booking.
 */
export async function createPaymentOrder(req, res) {
  try {
    const userId = req.user.id
    const bookingId = Number(req.params.bookingId)

    if (!Number.isInteger(bookingId) || bookingId <= 0) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid booking ID.',
      })
    }

    // Find booking belonging to the logged-in customer
    const [bookings] = await pool.query(
      `SELECT id, user_id, total_amount, booking_status, hold_expires_at
       FROM bookings
       WHERE id = ? AND user_id = ?`,
      [bookingId, userId]
    )

    if (bookings.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Booking not found.',
      })
    }

    const booking = bookings[0]

    if (booking.booking_status !== 'pending') {
      return res.status(400).json({
        status: 'error',
        message: 'This booking is not awaiting payment.',
      })
    }

    // Verify that the 10-minute booking hold is still active
    const [activeHold] = await pool.query(
      `SELECT id
       FROM bookings
       WHERE id = ?
         AND hold_expires_at > NOW()`,
      [bookingId]
    )

    if (activeHold.length === 0) {
      return res.status(400).json({
        status: 'error',
        message: 'Booking hold has expired. Please book again.',
      })
    }

    // Always calculate payment from the database amount
    const amount = Math.round(Number(booking.total_amount) * 100)

    if (!Number.isSafeInteger(amount) || amount <= 0) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid booking amount.',
      })
    }

    // Create Razorpay order
    const order = await razorpay.orders.create({
      amount,
      currency: 'INR',
      receipt: `booking_${bookingId}`,
      notes: {
        booking_id: String(bookingId),
        user_id: String(userId),
      },
    })

    // Save payment record
    await pool.query(
      `INSERT INTO payments
       (booking_id, user_id, amount, currency, gateway,
        razorpay_order_id, status)
       VALUES (?, ?, ?, 'INR', 'razorpay', ?, 'pending')`,
      [
        bookingId,
        userId,
        booking.total_amount,
        order.id,
      ]
    )

    return res.status(201).json({
      status: 'success',
      message: 'Payment order created successfully.',
      order: {
        id: order.id,
        amount: order.amount,
        currency: order.currency,
      },
      key_id: process.env.RAZORPAY_KEY_ID,
      booking_id: bookingId,
    })
  } catch (error) {
    console.error('[Create Payment Order Error]:', error)

    return res.status(500).json({
      status: 'error',
      message: 'Unable to create payment order.',
    })
  }
}
/**
 * Verify Razorpay payment signature and confirm booking.
 */
export async function verifyPayment(req, res) {
  const connection = await pool.getConnection()

  try {
    const userId = req.user.id
    const {
      booking_id,
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    } = req.body

    if (
      !booking_id ||
      !razorpay_order_id ||
      !razorpay_payment_id ||
      !razorpay_signature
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

    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex')

    const supplied = Buffer.from(razorpay_signature, 'hex')
    const expected = Buffer.from(expectedSignature, 'hex')

    if (
      supplied.length !== expected.length ||
      !crypto.timingSafeEqual(supplied, expected)
    ) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid payment signature.',
      })
    }

    await connection.beginTransaction()

    const [payments] = await connection.query(
      `SELECT * FROM payments
       WHERE booking_id = ? AND user_id = ?
         AND razorpay_order_id = ?
       FOR UPDATE`,
      [bookingId, userId, razorpay_order_id]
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
        message: 'Payment was already verified.',
      })
    }

    const [bookings] = await connection.query(
      `SELECT * FROM bookings
       WHERE id = ? AND user_id = ?
       FOR UPDATE`,
      [bookingId, userId]
    )

    if (
      bookings.length === 0 ||
      bookings[0].booking_status !== 'pending'
    ) {
      await connection.rollback()
      return res.status(400).json({
        status: 'error',
        message: 'Booking cannot be confirmed.',
      })
    }

    const booking = bookings[0]

    if (new Date(booking.hold_expires_at) <= new Date()) {
      await connection.rollback()
      return res.status(400).json({
        status: 'error',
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

    if (
      Number(payment.amount) !== Number(booking.total_amount)
    ) {
      await connection.rollback()
      return res.status(400).json({
        status: 'error',
        message: 'Payment amount mismatch.',
      })
    }

    await connection.query(
      `UPDATE payments
       SET status = 'success',
           razorpay_payment_id = ?,
           razorpay_signature = ?,
           paid_at = NOW()
       WHERE id = ?`,
      [razorpay_payment_id, razorpay_signature, payment.id]
    )

    await connection.query(
      `UPDATE bookings
       SET booking_status = 'confirmed',
           hold_expires_at = NULL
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

    await connection.commit()

    return res.json({
      status: 'success',
      message: 'Payment verified and booking confirmed.',
      booking_id: bookingId,
    })
  } catch (error) {
    await connection.rollback()
    console.error('[Verify Payment Error]:', error)

    return res.status(500).json({
      status: 'error',
      message: 'Payment verification failed.',
    })
  } finally {
    connection.release()
  }
}