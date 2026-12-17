import jwt from 'jsonwebtoken'
import pool from '../config/db.js'
import app from '../server.js'
import { setEmailTransportForTesting } from '../services/emailService.js'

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

function getFutureDate(daysAhead = 10) {
  const d = new Date()
  d.setDate(d.getDate() + daysAhead)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function getPastDate(daysAgo = 5) {
  const d = new Date()
  d.setDate(d.getDate() - daysAgo)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

async function runBookingTestSuite() {
  if (!BASE_URL) {
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const { port } = server.address()
        BASE_URL = `http://127.0.0.1:${port}/api`
        resolve()
      })
    })
  }

  // Intercept registration emails in-process to capture real verification tokens
  const capturedTokens = new Map()
  setEmailTransportForTesting(async ({ to, token }) => {
    capturedTokens.set(to, token)
    return { sent: true, configured: true, messageId: 'test-msg-id' }
  })

  console.log('\n======================================================')
  console.log('📅  Running Customer Booking & Multi-Slot Test Suite')
  console.log('======================================================\n')

  const uniqueId = Date.now()
  const phoneSuffix = String(uniqueId).slice(-8)

  const ownerEmail = `book_owner_${uniqueId}@example.com`
  const otherOwnerEmail = `other_owner_${uniqueId}@example.com`
  const customer1Email = `cust1_${uniqueId}@example.com`
  const customer2Email = `cust2_${uniqueId}@example.com`

  let ownerToken = null
  let otherOwnerToken = null
  let customer1Token = null
  let customer2Token = null
  let customer1Id = null

  let turfId = null
  const bookingDate = getFutureDate(10)
  const pastDate = getPastDate(2)
  let singleBookingId = null
  let multiBookingId = null

  // Setup: Register & approve Owner 1
  const ownerRes = await request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      full_name: 'Turf Owner Booking Test',
      email: ownerEmail,
      phone: `91${phoneSuffix}`,
      password: 'password123',
      role: 'owner',
      business_name: 'Champion Arena Indiranagar',
    }),
  })
  assert(ownerRes.status === 201, `Failed to register owner: ${ownerRes.body?.message}`)
  ownerToken = ownerRes.body.token
  createdUserIds.push(ownerRes.body.user.id)
  await pool.query('UPDATE turf_owners SET approval_status = "approved" WHERE user_id = ?', [
    ownerRes.body.user.id,
  ])

  // Setup: Register & approve Owner 2
  const otherOwnerRes = await request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      full_name: 'Other Turf Owner',
      email: otherOwnerEmail,
      phone: `92${phoneSuffix}`,
      password: 'password123',
      role: 'owner',
      business_name: 'Rival Sports Club',
    }),
  })
  assert(otherOwnerRes.status === 201, `Failed to register other owner: ${otherOwnerRes.body?.message}`)
  otherOwnerToken = otherOwnerRes.body.token
  createdUserIds.push(otherOwnerRes.body.user.id)
  await pool.query('UPDATE turf_owners SET approval_status = "approved" WHERE user_id = ?', [
    otherOwnerRes.body.user.id,
  ])

  // Setup: Register Customer 1 & Customer 2
  const cust1Res = await request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      full_name: 'Rahul Sharma',
      email: customer1Email,
      phone: `93${phoneSuffix}`,
      password: 'password123',
      role: 'customer',
    }),
  })
  assert(cust1Res.status === 201, `Failed to register customer 1: ${cust1Res.body?.message}`)
  customer1Id = cust1Res.body.user.id
  createdUserIds.push(customer1Id)

  const cust2Res = await request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      full_name: 'Amit Verma',
      email: customer2Email,
      phone: `94${phoneSuffix}`,
      password: 'password123',
      role: 'customer',
    }),
  })
  assert(cust2Res.status === 201, `Failed to register customer 2: ${cust2Res.body?.message}`)
  createdUserIds.push(cust2Res.body.user.id)

  // Verify Customer 1 & Customer 2 emails via real verify-email endpoint
  const v1 = await request('/auth/verify-email', {
    method: 'POST',
    body: JSON.stringify({ token: capturedTokens.get(customer1Email) }),
  })
  assert(v1.status === 200, 'Customer 1 verification should succeed')
  const v2 = await request('/auth/verify-email', {
    method: 'POST',
    body: JSON.stringify({ token: capturedTokens.get(customer2Email) }),
  })
  assert(v2.status === 200, 'Customer 2 verification should succeed')

  // Log in Customers explicitly (tests login flow -> booking flow)
  const login1 = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: customer1Email, password: 'password123' }),
  })
  assert(login1.status === 200 && login1.body.user.email_verified === true, 'Verified customer 1 login failed')
  customer1Token = login1.body.token

  const login2 = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: customer2Email, password: 'password123' }),
  })
  assert(login2.status === 200 && login2.body.user.email_verified === true, 'Verified customer 2 login failed')
  customer2Token = login2.body.token

  // Setup: Create and approve turf (06:00 to 22:00, 60 min slots, ₹600/hr)
  const turfRes = await request('/turfs', {
    method: 'POST',
    headers: { Authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({
      name: 'Champion Arena Indiranagar',
      description: 'FIFA quality turf for football and cricket.',
      address: '100 Feet Road',
      city: 'Bangalore',
      state: 'Karnataka',
      pincode: '560038',
      latitude: 12.9716,
      longitude: 77.6412,
      sports_supported: ['Football', 'Cricket'],
      price_per_hour: 600,
      slot_duration_minutes: 60,
      opening_time: '06:00:00',
      closing_time: '22:00:00',
      amenities: ['Parking', 'Washroom', 'Floodlights'],
    }),
  })
  assert(turfRes.status === 201, `Failed to create test turf: ${turfRes.body?.message}`)
  turfId = turfRes.body.turf.id
  createdTurfIds.push(turfId)
  await pool.query('UPDATE turfs SET approval_status = "approved", is_active = TRUE WHERE id = ?', [
    turfId,
  ])

  // TEST 1: Slot generation
  await runTest('1. Slot generation produces expected intervals from opening to closing time', async () => {
    const res = await request(`/turfs/${turfId}/slots?date=${bookingDate}`)
    assert(res.status === 200, `Expected 200, got ${res.status}`)
    assert(res.body.slots.length === 16, `Expected 16 slots, got ${res.body.slots.length}`)
    assert(res.body.slots[0].start_time === '06:00:00', 'Expected first slot 06:00:00')
    assert(res.body.slots[0].price === 600, 'Expected slot price 600')
  })

  // TEST 2: Auth validation checks on booking
  await runTest('2. Reject booking without auth, with "Bearer null", invalid token, or expired token (401)', async () => {
    const noAuth = await request('/bookings', {
      method: 'POST',
      body: JSON.stringify({ turf_id: turfId, date: bookingDate, start_time: '06:00:00' }),
    })
    assert(noAuth.status === 401, `Expected 401 for missing token, got ${noAuth.status}`)

    const nullToken = await request('/bookings', {
      method: 'POST',
      headers: { Authorization: 'Bearer null' },
      body: JSON.stringify({ turf_id: turfId, date: bookingDate, start_time: '06:00:00' }),
    })
    assert(nullToken.status === 401, `Expected 401 for Bearer null, got ${nullToken.status}`)

    const badToken = await request('/bookings', {
      method: 'POST',
      headers: { Authorization: 'Bearer malformed.jwt.token' },
      body: JSON.stringify({ turf_id: turfId, date: bookingDate, start_time: '06:00:00' }),
    })
    assert(badToken.status === 401, `Expected 401 for bad token, got ${badToken.status}`)

    const expiredToken = jwt.sign(
      { id: customer1Id, email: customer1Email, role: 'customer' },
      process.env.JWT_SECRET,
      { expiresIn: '-5s' }
    )
    const expRes = await request('/bookings', {
      method: 'POST',
      headers: { Authorization: `Bearer ${expiredToken}` },
      body: JSON.stringify({ turf_id: turfId, date: bookingDate, start_time: '06:00:00' }),
    })
    assert(expRes.status === 401, `Expected 401 for expired token, got ${expRes.status}`)
    assert(expRes.body.message.toLowerCase().includes('expired'), 'Expected expired token message')
  })

  // TEST 3: Past date validation
  await runTest('3. Reject past-date slot query and booking attempt', async () => {
    const slotsRes = await request(`/turfs/${turfId}/slots?date=${pastDate}`)
    assert(slotsRes.status === 200, `Expected 200, got ${slotsRes.status}`)
    assert(slotsRes.body.slots.every((s) => !s.is_available && s.status === 'past'), 'Past slots should be unavailable')

    const bookRes = await request('/bookings', {
      method: 'POST',
      headers: { Authorization: `Bearer ${customer1Token}` },
      body: JSON.stringify({ turf_id: turfId, date: pastDate, start_time: '10:00:00' }),
    })
    assert(bookRes.status === 400, `Expected 400 for past date, got ${bookRes.status}`)
  })

  // TEST 4: Turf owner cannot book
  await runTest('4. Turf Owner account cannot create bookings (403 Forbidden)', async () => {
    const res = await request('/bookings', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({ turf_id: turfId, date: bookingDate, start_time: '06:00:00' }),
    })
    assert(res.status === 403, `Expected 403, got ${res.status}`)
  })

  // TEST 5: One-hour booking (06:00 AM - 07:00 AM) with valid login token
  await runTest('5. One-hour booking succeeds (06:00 AM - 07:00 AM, ₹600)', async () => {
    const res = await request('/bookings', {
      method: 'POST',
      headers: { Authorization: `Bearer ${customer1Token}` },
      body: JSON.stringify({
        turf_id: turfId,
        date: bookingDate,
        start_time: '06:00:00',
        end_time: '07:00:00',
        total_amount: 1, // spoofed price must be ignored by backend
      }),
    })
    assert(res.status === 201, `Expected 201, got ${res.status}: ${res.body?.message}`)
    assert(res.body.booking.total_amount === 600, `Expected ₹600, got ${res.body.booking.total_amount}`)
    assert(res.body.booking.duration_minutes === 60, 'Expected 60 minutes')
    singleBookingId = res.body.booking.id
    createdBookingIds.push(singleBookingId)
  })

  // TEST 6: Three-hour continuous booking (10:00 AM - 01:00 PM -> ₹1,800, 1 booking + 3 locked slots)
  await runTest('6. Three-hour booking creates 1 record (10:00 AM - 01:00 PM, 180 mins, ₹1800) & locks 3 slots', async () => {
    const res = await request('/bookings', {
      method: 'POST',
      headers: { Authorization: `Bearer ${customer1Token}` },
      body: JSON.stringify({
        turf_id: turfId,
        date: bookingDate,
        start_time: '10:00:00',
        end_time: '13:00:00',
        slot_times: ['10:00:00', '11:00:00', '12:00:00'],
      }),
    })
    assert(res.status === 201, `Expected 201, got ${res.status}: ${res.body?.message}`)
    assert(res.body.booking.total_amount === 1800, `Expected ₹1800, got ${res.body.booking.total_amount}`)
    assert(res.body.booking.duration_minutes === 180, 'Expected 180 minutes')
    assert(res.body.booking.slots_count === 3, 'Expected 3 slots locked')
    multiBookingId = res.body.booking.id
    createdBookingIds.push(multiBookingId)

    // Verify DB state: 1 booking row, 3 turf_slots rows linked to booking_id
    const [slotRows] = await pool.query(
      'SELECT start_time, status, booking_id FROM turf_slots WHERE booking_id = ? ORDER BY start_time ASC',
      [multiBookingId]
    )
    assert(slotRows.length === 3, `Expected 3 slots linked to booking ${multiBookingId}, got ${slotRows.length}`)
    assert(slotRows.every((s) => s.status === 'hold'), 'All 3 slots must be on hold until payment')
  })

  // TEST 7: Disconnected slots rejected
  await runTest('7. Disconnected slots are rejected (400 Bad Request)', async () => {
    const res = await request('/bookings', {
      method: 'POST',
      headers: { Authorization: `Bearer ${customer2Token}` },
      body: JSON.stringify({
        turf_id: turfId,
        date: bookingDate,
        slot_times: ['14:00:00', '16:00:00'], // missing 15:00:00
      }),
    })
    assert(res.status === 400, `Expected 400 for disconnected slots, got ${res.status}`)
  })

  // TEST 8: Overlapping booking rejected (09:00 AM - 11:00 AM overlaps 10:00 AM - 01:00 PM)
  await runTest('8. Overlapping time range booking is rejected (409 Conflict)', async () => {
    const res = await request('/bookings', {
      method: 'POST',
      headers: { Authorization: `Bearer ${customer2Token}` },
      body: JSON.stringify({
        turf_id: turfId,
        date: bookingDate,
        start_time: '09:00:00',
        end_time: '11:00:00',
      }),
    })
    assert(res.status === 409, `Expected 409 Conflict, got ${res.status}: ${res.body?.message}`)
  })

  // TEST 9: Unavailable middle slot & atomic rollback verification
  await runTest('9. Unavailable middle slot rejects entire range and rolls back atomically', async () => {
    // Book 15:00 - 16:00 first
    const midRes = await request('/bookings', {
      method: 'POST',
      headers: { Authorization: `Bearer ${customer2Token}` },
      body: JSON.stringify({
        turf_id: turfId,
        date: bookingDate,
        start_time: '15:00:00',
        end_time: '16:00:00',
      }),
    })
    assert(midRes.status === 201, 'Middle slot setup booking failed')
    createdBookingIds.push(midRes.body.booking.id)

    // Customer 1 tries 14:00 - 17:00 (middle slot 15:00 is booked!)
    const rangeRes = await request('/bookings', {
      method: 'POST',
      headers: { Authorization: `Bearer ${customer1Token}` },
      body: JSON.stringify({
        turf_id: turfId,
        date: bookingDate,
        start_time: '14:00:00',
        end_time: '17:00:00',
      }),
    })
    assert(rangeRes.status === 409, `Expected 409 when middle slot unavailable, got ${rangeRes.status}`)

    // Verify 14:00 and 16:00 were NOT left booked (atomic rollback)
    const [checkSlots] = await pool.query(
      `SELECT start_time, status FROM turf_slots
       WHERE turf_id = ? AND slot_date = ? AND start_time IN ('14:00:00', '16:00:00')`,
      [turfId, bookingDate]
    )
    const anyBooked = checkSlots.some((s) => s.status === 'booked')
    assert(!anyBooked, '14:00 and 16:00 must remain available after rollback')
  })

  // TEST 10: Concurrent overlapping multi-slot race condition
  await runTest('10. Concurrent overlapping multi-slot requests: Only one succeeds (201 vs 409)', async () => {
    // Customer 1 requests 18:00 - 20:00 while Customer 2 concurrently requests 19:00 - 21:00
    const [r1, r2] = await Promise.all([
      request('/bookings', {
        method: 'POST',
        headers: { Authorization: `Bearer ${customer1Token}` },
        body: JSON.stringify({
          turf_id: turfId,
          date: bookingDate,
          start_time: '18:00:00',
          end_time: '20:00:00',
        }),
      }),
      request('/bookings', {
        method: 'POST',
        headers: { Authorization: `Bearer ${customer2Token}` },
        body: JSON.stringify({
          turf_id: turfId,
          date: bookingDate,
          start_time: '19:00:00',
          end_time: '21:00:00',
        }),
      }),
    ])

    const statuses = [r1.status, r2.status].sort()
    assert(
      statuses[0] === 201 && statuses[1] === 409,
      `Expected one 201 and one 409 for overlapping race, got ${statuses.join(' & ')}`
    )

    const winner = r1.status === 201 ? r1 : r2
    createdBookingIds.push(winner.body.booking.id)
  })

  // TEST 11: Customer booking history shows full range & duration
  await runTest('11. Customer booking history returns continuous ranges and duration', async () => {
    const res = await request('/bookings/my-bookings', {
      headers: { Authorization: `Bearer ${customer1Token}` },
    })
    assert(res.status === 200, `Expected 200, got ${res.status}`)
    const multi = res.body.bookings.find((b) => b.id === multiBookingId)
    assert(multi, 'Multi-hour booking should appear in customer history')
    assert(multi.start_time === '10:00:00' && multi.end_time === '13:00:00', 'Range mismatch')
    assert(multi.duration_minutes === 180, 'Duration should be 180 mins')
    assert(multi.total_amount === 1800, 'Amount should be 1800')
  })

  // TEST 12: Owner booking access & isolation
  await runTest('12. Owner views bookings for their arena; other owner cannot', async () => {
    const ownerResList = await request('/bookings/owner/my-turf-bookings', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    })
    assert(ownerResList.status === 200, `Expected 200, got ${ownerResList.status}`)
    const foundMulti = ownerResList.body.bookings.find((b) => b.id === multiBookingId)
    assert(foundMulti && foundMulti.duration_minutes === 180, 'Owner view should include 3-hr booking')

    const otherResList = await request('/bookings/owner/my-turf-bookings', {
      headers: { Authorization: `Bearer ${otherOwnerToken}` },
    })
    assert(otherResList.status === 200 && otherResList.body.bookings.length === 0, 'Other owner should see 0 bookings')

    const forbiddenDetail = await request(`/bookings/${multiBookingId}`, {
      headers: { Authorization: `Bearer ${otherOwnerToken}` },
    })
    assert(forbiddenDetail.status === 403, 'Other owner must receive 403 on GET /bookings/:id')
  })

  // Cleanup
  console.log('\n🧹 Cleaning up booking test artifacts from database...')
  if (createdBookingIds.length > 0) {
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

  setEmailTransportForTesting(null)

  console.log('\n======================================================')
  console.log(`Test Results: ${passedCount} passed, ${failedCount} failed`)
  console.log('======================================================\n')

  if (server) {
    await new Promise((resolve) => server.close(resolve))
  }
  await pool.end()
  process.exit(failedCount > 0 ? 1 : 0)
}

runBookingTestSuite().catch(async (err) => {
  console.error('Fatal test error:', err)
  if (server) {
    await new Promise((resolve) => server.close(resolve))
  }
  await pool.end()
  process.exit(1)
})
