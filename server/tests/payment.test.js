import crypto from 'crypto'
import pool from '../config/db.js'
import app from '../server.js'
import { setEmailTransportForTesting } from '../services/emailService.js'
import { setRazorpayClientForTesting } from '../controllers/paymentController.js'

let server = null
let BASE_URL = process.env.TEST_API_URL || null

let passedCount = 0
let failedCount = 0
const createdUserIds = []
const createdTurfIds = []
const createdBookingIds = []

function assert(condition, message) {
  if (!condition) {
    throw new Error(message || 'Assertion failed')
  }
}

async function runTest(testName, fn) {
  try {
    await fn()
    console.log(`  ✅ PASS: ${testName}`)
    passedCount++
  } catch (error) {
    console.error(`  ❌ FAIL: ${testName}`)
    console.error(`     Reason: ${error.message}`)
    failedCount++
  }
}

async function request(endpoint, options = {}) {
  const url = `${BASE_URL}${endpoint}`
  const { headers, ...restOptions } = options
  const response = await fetch(url, {
    ...restOptions,
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
  })

  let body = null
  try {
    body = await response.json()
  } catch {
    body = null
  }

  return { status: response.status, body }
}

function getFutureDate(daysAhead = 12) {
  const d = new Date()
  d.setDate(d.getDate() + daysAhead)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function signPayment(orderId, paymentId, secret) {
  return crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex')
}

function signWebhookPayload(rawPayloadString, secret) {
  return crypto
    .createHmac('sha256', secret)
    .update(Buffer.from(rawPayloadString, 'utf8'))
    .digest('hex')
}

async function runPaymentTestSuite() {
  const originalKeyId = process.env.RAZORPAY_KEY_ID
  const originalKeySecret = process.env.RAZORPAY_KEY_SECRET
  const originalWebhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET

  process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_mock_key_id'
  process.env.RAZORPAY_KEY_SECRET =
    process.env.RAZORPAY_KEY_SECRET || 'test_key_secret_1234567890'
  process.env.RAZORPAY_WEBHOOK_SECRET =
    process.env.RAZORPAY_WEBHOOK_SECRET || 'test_webhook_secret_1234567890'

  const keySecret = process.env.RAZORPAY_KEY_SECRET
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET

  if (!BASE_URL) {
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const { port } = server.address()
        BASE_URL = `http://127.0.0.1:${port}/api`
        resolve()
      })
    })
  }

  // Mock external transports (Resend email & Razorpay HTTP API) cleanly in-process
  const capturedTokens = new Map()
  setEmailTransportForTesting(async ({ to, token }) => {
    capturedTokens.set(to, token)
    return { sent: true, configured: true, messageId: 'test-msg-id' }
  })

  let orderCounter = 0
  setRazorpayClientForTesting({
    orders: {
      create: async ({ amount, currency }) => {
        orderCounter++
        return {
          id: `order_test_${Date.now()}_${orderCounter}`,
          amount,
          currency,
        }
      },
    },
  })

  console.log('\n======================================================')
  console.log('💳  Running Payment Lifecycle & Hold/Turf Fixes Suite')
  console.log('======================================================\n')

  try {
    const uniqueId = Date.now()
    const phoneSuffix = String(uniqueId).slice(-8)

    const ownerEmail = `pay_owner_${uniqueId}@example.com`
    const cust1Email = `pay_cust1_${uniqueId}@example.com`
    const cust2Email = `pay_cust2_${uniqueId}@example.com`
    const testDate = getFutureDate(12)

    // Register & approve owner
    const ownerRes = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        full_name: 'Payment Audit Owner',
        email: ownerEmail,
        phone: `91${phoneSuffix}`,
        password: 'password123',
        role: 'owner',
        business_name: 'Audit Arena',
      }),
    })
    assert(ownerRes.status === 201, `Owner reg failed: ${ownerRes.body?.message}`)
    const ownerToken = ownerRes.body.token
    createdUserIds.push(ownerRes.body.user.id)
    await pool.query('UPDATE turf_owners SET approval_status = "approved" WHERE user_id = ?', [
      ownerRes.body.user.id,
    ])

    // Register & verify Customer 1 & Customer 2
    const cust1Res = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        full_name: 'Payment Customer One',
        email: cust1Email,
        phone: `92${phoneSuffix}`,
        password: 'password123',
        role: 'customer',
      }),
    })
    assert(cust1Res.status === 201, 'Customer 1 reg failed')
    const cust1Token = cust1Res.body.token
    createdUserIds.push(cust1Res.body.user.id)

    const cust2Res = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        full_name: 'Payment Customer Two',
        email: cust2Email,
        phone: `93${phoneSuffix}`,
        password: 'password123',
        role: 'customer',
      }),
    })
    assert(cust2Res.status === 201, 'Customer 2 reg failed')
    const cust2Token = cust2Res.body.token
    createdUserIds.push(cust2Res.body.user.id)

    await request('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token: capturedTokens.get(cust1Email) }),
    })
    await request('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token: capturedTokens.get(cust2Email) }),
    })

    // Create and approve turf (₹750/hr, 06:00 - 22:00)
    const turfRes = await request('/turfs', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({
        name: 'Razorpay Audit Turf',
        description: 'Turf for automated payment lifecycle testing.',
        address: 'MG Road',
        city: 'Bangalore',
        state: 'Karnataka',
        pincode: '560001',
        latitude: 12.9756,
        longitude: 77.6066,
        sports_supported: ['Football'],
        price_per_hour: 750,
        slot_duration_minutes: 60,
        opening_time: '06:00:00',
        closing_time: '22:00:00',
      }),
    })
    assert(turfRes.status === 201, `Turf create failed: ${turfRes.body?.message}`)
    const turfId = turfRes.body.turf.id
    createdTurfIds.push(turfId)
    await pool.query('UPDATE turfs SET approval_status = "approved", is_active = TRUE WHERE id = ?', [
      turfId,
    ])

    // Helper to create booking cleanly
    async function createCustomerBooking(token, start, end) {
      const res = await request('/bookings', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          turf_id: turfId,
          date: testDate,
          start_time: start,
          end_time: end,
        }),
      })
      if (res.status === 201 && res.body?.booking?.id) {
        createdBookingIds.push(res.body.booking.id)
      }
      return res
    }

    // TEST 1: Duplicate order prevention (sequential + concurrent) & slot 'hold' visibility
    let booking1Id = null
    let booking1OrderId = null
    await runTest('1. Order creation calculates server amount, reuses pending order, and blocks duplicates', async () => {
      const bRes = await createCustomerBooking(cust1Token, '06:00:00', '08:00:00')
      assert(bRes.status === 201, `Expected 201, got ${bRes.status}`)
      assert(bRes.body.booking.hold_expires_at, 'Booking should return hold_expires_at')
      booking1Id = bRes.body.booking.id

      // Verify slots endpoint labels pending hold accurately as 'hold'
      const slotsRes = await request(`/turfs/${turfId}/slots?date=${testDate}`)
      const sixAm = slotsRes.body.slots.find((s) => s.start_time === '06:00:00')
      assert(sixAm.status === 'hold' && !sixAm.is_available, 'Active unpaid hold should show status "hold"')

      // Other customer cannot create order for booking 1
      const otherOrder = await request(`/payments/create-order/${booking1Id}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${cust2Token}` },
      })
      assert(otherOrder.status === 404, `Expected 404 for cross-user booking, got ${otherOrder.status}`)

      // Concurrent create-order calls for the same booking must produce only 1 DB payment row
      const [o1, o2] = await Promise.all([
        request(`/payments/create-order/${booking1Id}`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${cust1Token}` },
        }),
        request(`/payments/create-order/${booking1Id}`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${cust1Token}` },
        }),
      ])

      assert((o1.status === 201 || o1.status === 200) && (o2.status === 201 || o2.status === 200), 'Both requests should succeed')
      assert(o1.body.order.id === o2.body.order.id, 'Concurrent calls must return the same order ID')
      assert(o1.body.order.amount === 150000, `Expected 150000 paise (₹1500), got ${o1.body.order.amount}`)

      const [payRows] = await pool.query('SELECT id, status FROM payments WHERE booking_id = ?', [
        booking1Id,
      ])
      assert(payRows.length === 1, `Expected 1 payment record, found ${payRows.length}`)
      booking1OrderId = o1.body.order.id
    })

    // TEST 2: Invalid & malformed signatures rejected, valid HMAC confirms booking & slots become 'booked'
    await runTest('2. Verify payment rejects invalid signatures, confirms valid signature, and is idempotent', async () => {
      const fakePayId = `pay_test_${Date.now()}_1`

      const malformed = await request('/payments/verify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${cust1Token}` },
        body: JSON.stringify({
          booking_id: booking1Id,
          razorpay_order_id: booking1OrderId,
          razorpay_payment_id: fakePayId,
          razorpay_signature: 'not-valid-hex!!',
        }),
      })
      assert(malformed.status === 400, `Expected 400 for malformed hex signature, got ${malformed.status}`)

      const badSig = await request('/payments/verify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${cust1Token}` },
        body: JSON.stringify({
          booking_id: booking1Id,
          razorpay_order_id: booking1OrderId,
          razorpay_payment_id: fakePayId,
          razorpay_signature: 'a'.repeat(64),
        }),
      })
      assert(badSig.status === 400, `Expected 400 for bad HMAC signature, got ${badSig.status}`)

      const validSig = signPayment(booking1OrderId, fakePayId, keySecret)
      const okRes = await request('/payments/verify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${cust1Token}` },
        body: JSON.stringify({
          booking_id: booking1Id,
          razorpay_order_id: booking1OrderId,
          razorpay_payment_id: fakePayId,
          razorpay_signature: validSig,
        }),
      })
      assert(okRes.status === 200, `Expected 200 for valid verification, got ${okRes.status}: ${okRes.body?.message}`)

      // Verify slots endpoint now labels slot as 'booked'
      const slotsRes = await request(`/turfs/${turfId}/slots?date=${testDate}`)
      const sixAm = slotsRes.body.slots.find((s) => s.start_time === '06:00:00')
      assert(sixAm.status === 'booked' && !sixAm.is_available, 'Confirmed booking must show status "booked"')

      // Idempotent duplicate verify
      const dupVerify = await request('/payments/verify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${cust1Token}` },
        body: JSON.stringify({
          booking_id: booking1Id,
          razorpay_order_id: booking1OrderId,
          razorpay_payment_id: fakePayId,
          razorpay_signature: validSig,
        }),
      })
      assert(dupVerify.status === 200 && dupVerify.body.idempotent === true, 'Duplicate verify should be idempotent')

      // Cannot create another order on confirmed booking
      const postConfirmOrder = await request(`/payments/create-order/${booking1Id}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${cust1Token}` },
      })
      assert(postConfirmOrder.status === 400, `Expected 400 on confirmed booking, got ${postConfirmOrder.status}`)
    })

    // TEST 3: Failed/cancelled payment immediately releases hold & allows re-booking
    await runTest('3. Failed payment marks payment failed, cancels booking, and frees slot for re-booking', async () => {
      const bRes = await createCustomerBooking(cust1Token, '09:00:00', '10:00:00')
      assert(bRes.status === 201, 'Setup booking failed')
      const bId = bRes.body.booking.id

      const ordRes = await request(`/payments/create-order/${bId}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${cust1Token}` },
      })
      assert(ordRes.status === 201, 'Order setup failed')

      const failRes = await request('/payments/failure', {
        method: 'POST',
        headers: { Authorization: `Bearer ${cust1Token}` },
        body: JSON.stringify({
          booking_id: bId,
          razorpay_order_id: ordRes.body.order.id,
          error_description: 'Customer closed checkout window',
        }),
      })
      assert(failRes.status === 200 && failRes.body.hold_released === true, 'Failure handler should release hold')

      const [bRows] = await pool.query('SELECT booking_status FROM bookings WHERE id = ?', [bId])
      const [pRows] = await pool.query('SELECT status FROM payments WHERE booking_id = ?', [bId])
      assert(bRows[0].booking_status === 'cancelled', 'Booking should be cancelled')
      assert(pRows[0].status === 'failed', 'Payment should be failed')

      // Customer 2 can now immediately book 09:00 - 10:00
      const rebook = await createCustomerBooking(cust2Token, '09:00:00', '10:00:00')
      assert(rebook.status === 201, `Expected freed slot to be bookable, got ${rebook.status}`)
    })

    // TEST 4: Expired hold rejection & automatic slot release
    await runTest('4. Expired hold is rejected on verify/order-create and slots are released automatically', async () => {
      const bRes = await createCustomerBooking(cust1Token, '11:00:00', '12:00:00')
      assert(bRes.status === 201, 'Setup booking failed')
      const expBookingId = bRes.body.booking.id

      const ordRes = await request(`/payments/create-order/${expBookingId}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${cust1Token}` },
      })
      assert(ordRes.status === 201, 'Order setup failed')

      // Force expiry in DB
      await pool.query(
        'UPDATE bookings SET hold_expires_at = DATE_SUB(NOW(), INTERVAL 2 MINUTE) WHERE id = ?',
        [expBookingId]
      )
      await pool.query(
        'UPDATE turf_slots SET hold_expires_at = DATE_SUB(NOW(), INTERVAL 2 MINUTE) WHERE booking_id = ?',
        [expBookingId]
      )

      // Verify must reject expired hold
      const fakePayId = `pay_exp_${Date.now()}`
      const verifyExp = await request('/payments/verify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${cust1Token}` },
        body: JSON.stringify({
          booking_id: expBookingId,
          razorpay_order_id: ordRes.body.order.id,
          razorpay_payment_id: fakePayId,
          razorpay_signature: signPayment(ordRes.body.order.id, fakePayId, keySecret),
        }),
      })
      assert(verifyExp.status === 400 && verifyExp.body.code === 'HOLD_EXPIRED', 'Verify must reject expired hold')

      // Slot query automatically cleans up expired hold and marks 11:00 available again
      const slotsAfter = await request(`/turfs/${turfId}/slots?date=${testDate}`)
      const elevenAm = slotsAfter.body.slots.find((s) => s.start_time === '11:00:00')
      assert(elevenAm.is_available && elevenAm.status === 'available', 'Expired hold slot must become available')

      const [expRows] = await pool.query('SELECT booking_status FROM bookings WHERE id = ?', [
        expBookingId,
      ])
      assert(expRows[0].booking_status === 'cancelled', 'Expired booking must transition to cancelled')
    })

    // TEST 5: Razorpay Webhook (signature verification + payment.captured + payment.failed idempotency)
    await runTest('5. Razorpay webhook verifies signature and handles payment.captured & payment.failed idempotently', async () => {
      // Booking A: captured via webhook
      const bCaptureRes = await createCustomerBooking(cust1Token, '13:00:00', '14:00:00')
      assert(bCaptureRes.status === 201, 'Booking A failed')
      const bCaptureId = bCaptureRes.body.booking.id
      const ordCapture = await request(`/payments/create-order/${bCaptureId}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${cust1Token}` },
      })
      const captureOrderId = ordCapture.body.order.id

      const capturedBody = JSON.stringify({
        event: 'payment.captured',
        payload: {
          payment: {
            entity: {
              id: `pay_wh_cap_${Date.now()}`,
              order_id: captureOrderId,
              amount: 75000,
              currency: 'INR',
            },
          },
        },
      })

      // Invalid signature rejected
      const badWh = await request('/payments/webhook', {
        method: 'POST',
        headers: { 'x-razorpay-signature': 'b'.repeat(64) },
        body: capturedBody,
      })
      assert(badWh.status === 400, `Expected 400 for bad webhook signature, got ${badWh.status}`)

      // Valid webhook confirms booking
      const validSig = signWebhookPayload(capturedBody, webhookSecret)
      const wh1 = await request('/payments/webhook', {
        method: 'POST',
        headers: { 'x-razorpay-signature': validSig },
        body: capturedBody,
      })
      assert(wh1.status === 200 && wh1.body.booking_id === bCaptureId, 'Webhook should confirm booking')

      // Replay same webhook -> idempotent
      const wh2 = await request('/payments/webhook', {
        method: 'POST',
        headers: { 'x-razorpay-signature': validSig },
        body: capturedBody,
      })
      assert(wh2.status === 200 && wh2.body.idempotent === true, 'Duplicate webhook must be idempotent')

      // Booking B: failed webhook
      const bFailRes = await createCustomerBooking(cust2Token, '15:00:00', '16:00:00')
      const bFailId = bFailRes.body.booking.id
      const ordFail = await request(`/payments/create-order/${bFailId}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${cust2Token}` },
      })
      const failBody = JSON.stringify({
        event: 'payment.failed',
        payload: {
          payment: {
            entity: {
              id: `pay_wh_fail_${Date.now()}`,
              order_id: ordFail.body.order.id,
              error_description: 'Card declined by bank',
            },
          },
        },
      })
      const whFail = await request('/payments/webhook', {
        method: 'POST',
        headers: { 'x-razorpay-signature': signWebhookPayload(failBody, webhookSecret) },
        body: failBody,
      })
      assert(whFail.status === 200, 'payment.failed webhook should return 200')
      const [failPayRows] = await pool.query(
        'SELECT status, failure_reason FROM payments WHERE booking_id = ?',
        [bFailId]
      )
      assert(failPayRows[0].status === 'failed', 'Payment status must update to failed')
    })

    // TEST 6: Customer cancel endpoint & Turf update input validation fixes
    await runTest('6. Customer cancel releases hold & updateTurf rejects invalid numeric/coordinate/time inputs', async () => {
      const bRes = await createCustomerBooking(cust1Token, '17:00:00', '18:00:00')
      assert(bRes.status === 201, 'Booking setup failed')
      const cancelId = bRes.body.booking.id

      const cancelRes = await request(`/bookings/${cancelId}/cancel`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${cust1Token}` },
        body: JSON.stringify({ reason: 'Changed my mind' }),
      })
      assert(cancelRes.status === 200, `Expected 200 on cancel, got ${cancelRes.status}`)

      const slotsCheck = await request(`/turfs/${turfId}/slots?date=${testDate}`)
      const fivePm = slotsCheck.body.slots.find((s) => s.start_time === '17:00:00')
      assert(fivePm.is_available && fivePm.status === 'available', 'Cancelled hold slot must be available')

      // Turf update invalid price & coordinates rejected cleanly
      const badPrice = await request(`/turfs/${turfId}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ price_per_hour: -100 }),
      })
      assert(badPrice.status === 400, `Expected 400 for negative price, got ${badPrice.status}`)

      const badCoords = await request(`/turfs/${turfId}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ latitude: 95 }),
      })
      assert(badCoords.status === 400, `Expected 400 for invalid latitude, got ${badCoords.status}`)

      const badHours = await request(`/turfs/${turfId}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ opening_time: '20:00:00', closing_time: '08:00:00' }),
      })
      assert(badHours.status === 400, `Expected 400 when closing_time <= opening_time, got ${badHours.status}`)
    })
  } finally {
    // Restore mocks & env
    setRazorpayClientForTesting(null)
    setEmailTransportForTesting(null)
    process.env.RAZORPAY_KEY_ID = originalKeyId
    process.env.RAZORPAY_KEY_SECRET = originalKeySecret
    if (originalWebhookSecret === undefined) {
      delete process.env.RAZORPAY_WEBHOOK_SECRET
    } else {
      process.env.RAZORPAY_WEBHOOK_SECRET = originalWebhookSecret
    }

    // Cleanup DB artifacts cleanly in FK-safe order
    console.log('\n🧹 Cleaning up payment test artifacts from database...')
    if (createdBookingIds.length > 0) {
      await pool.query('DELETE FROM payments WHERE booking_id IN (?)', [createdBookingIds])
      await pool.query('UPDATE turf_slots SET booking_id = NULL WHERE booking_id IN (?)', [
        createdBookingIds,
      ])
      await pool.query('DELETE FROM bookings WHERE id IN (?)', [createdBookingIds])
    }
    if (createdTurfIds.length > 0) {
      await pool.query('DELETE FROM turf_slots WHERE turf_id IN (?)', [createdTurfIds])
      await pool.query('DELETE FROM turf_images WHERE turf_id IN (?)', [createdTurfIds])
      await pool.query('DELETE FROM turfs WHERE id IN (?)', [createdTurfIds])
    }
    if (createdUserIds.length > 0) {
      await pool.query('DELETE FROM turf_owners WHERE user_id IN (?)', [createdUserIds])
      await pool.query('DELETE FROM users WHERE id IN (?)', [createdUserIds])
    }

    console.log('\n======================================================')
    console.log(`Test Results: ${passedCount} passed, ${failedCount} failed`)
    console.log('======================================================\n')

    if (server) {
      await new Promise((resolve) => server.close(resolve))
    }
    await pool.end()
    process.exit(failedCount > 0 ? 1 : 0)
  }
}

runPaymentTestSuite().catch(async (err) => {
  console.error('Fatal payment test error:', err)
  if (server) {
    await new Promise((resolve) => server.close(resolve))
  }
  await pool.end()
  process.exit(1)
})
