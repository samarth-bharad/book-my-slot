import pool from '../config/db.js'

const BASE_URL = process.env.TEST_API_URL || 'http://127.0.0.1:5000/api'

let passedCount = 0
let failedCount = 0
const createdUserIds = []
const createdTurfIds = []
const createdBookingIds = []
const createdSlotIds = []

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

// Helper to get formatted future date YYYY-MM-DD
function getFutureDate(daysAhead = 7) {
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
  console.log('\n======================================================')
  console.log('📅  Running Customer Booking System API Test Suite')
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

  let ownerId = null
  let turfId = null
  let bookingDate = getFutureDate(10)
  let pastDate = getPastDate(2)
  let firstBookingId = null

  // 1. Setup: Register Owner 1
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
  const ownerUserId = ownerRes.body.user.id
  createdUserIds.push(ownerUserId)

  // Approve Owner 1 directly in MySQL
  await pool.query('UPDATE turf_owners SET approval_status = "approved" WHERE user_id = ?', [ownerUserId])
  const [ownerRows] = await pool.query('SELECT id FROM turf_owners WHERE user_id = ?', [ownerUserId])
  ownerId = ownerRows[0].id

  // 2. Setup: Register Owner 2 (for owner authorization testing)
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
  await pool.query('UPDATE turf_owners SET approval_status = "approved" WHERE user_id = ?', [otherOwnerRes.body.user.id])

  // 3. Setup: Register Customer 1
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
  customer1Token = cust1Res.body.token
  createdUserIds.push(cust1Res.body.user.id)

  // 4. Setup: Register Customer 2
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
  customer2Token = cust2Res.body.token
  createdUserIds.push(cust2Res.body.user.id)

  // 5. Setup: Create and approve a turf (06:00 to 22:00, 60 mins duration, 1200/hr)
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
      price_per_hour: 1200,
      slot_duration_minutes: 60,
      opening_time: '06:00:00',
      closing_time: '22:00:00',
      amenities: ['Parking', 'Washroom', 'Floodlights'],
    }),
  })
  assert(turfRes.status === 201, `Failed to create test turf: ${turfRes.body?.message}`)
  turfId = turfRes.body.turf.id
  createdTurfIds.push(turfId)

  // Manually approve turf in DB for public visibility & bookings
  await pool.query('UPDATE turfs SET approval_status = "approved", is_active = TRUE WHERE id = ?', [turfId])

  // TEST 1: Slot generation according to turf configuration
  await runTest('1. Slot generation produces expected intervals from opening to closing time', async () => {
    const res = await request(`/turfs/${turfId}/slots?date=${bookingDate}`)
    assert(res.status === 200, `Expected 200, got ${res.status}: ${res.body?.message}`)
    assert(res.body.status === 'success', 'Expected success status')
    assert(Array.isArray(res.body.slots), 'Expected slots array')
    // 06:00 to 22:00 with 60 min slots = 16 slots
    assert(res.body.slots.length === 16, `Expected 16 slots, got ${res.body.slots.length}`)
    assert(res.body.slots[0].start_time === '06:00:00', 'Expected first slot at 06:00:00')
    assert(res.body.slots[0].end_time === '07:00:00', 'Expected first slot end at 07:00:00')
    assert(res.body.slots[15].start_time === '21:00:00', 'Expected last slot at 21:00:00')
    assert(res.body.slots[15].end_time === '22:00:00', 'Expected last slot end at 22:00:00')
    assert(res.body.slots[0].is_available === true, 'Future slots must be available')
  })

  // TEST 2: Past date validation
  await runTest('2. Past date query returns slots with is_available false', async () => {
    const res = await request(`/turfs/${turfId}/slots?date=${pastDate}`)
    assert(res.status === 200, `Expected 200, got ${res.status}`)
    const allUnavailable = res.body.slots.every((s) => s.is_available === false && s.status === 'past')
    assert(allUnavailable, 'All slots on past dates must be marked unavailable with status past')
  })

  // TEST 3: Past date booking rejected
  await runTest('3. Reject booking creation attempt for past date (400 Bad Request)', async () => {
    const res = await request('/bookings', {
      method: 'POST',
      headers: { Authorization: `Bearer ${customer1Token}` },
      body: JSON.stringify({
        turf_id: turfId,
        date: pastDate,
        start_time: '10:00:00',
      }),
    })
    assert(res.status === 400, `Expected 400, got ${res.status}`)
    assert(res.body.message?.includes('past dates'), `Expected past date message, got: ${res.body.message}`)
  })

  // TEST 4: Unauthenticated booking rejected
  await runTest('4. Reject unauthenticated booking request (401 Unauthorized)', async () => {
    const res = await request('/bookings', {
      method: 'POST',
      body: JSON.stringify({
        turf_id: turfId,
        date: bookingDate,
        start_time: '18:00:00',
      }),
    })
    assert(res.status === 401, `Expected 401, got ${res.status}`)
  })

  // TEST 5: Turf owner cannot book
  await runTest('5. Turf Owner account cannot create bookings (403 Forbidden)', async () => {
    const res = await request('/bookings', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({
        turf_id: turfId,
        date: bookingDate,
        start_time: '18:00:00',
      }),
    })
    assert(res.status === 403, `Expected 403, got ${res.status}`)
    assert(res.body.message?.includes('customer accounts'), `Expected customer-only message, got: ${res.body.message}`)
  })

  // TEST 6: Customer 1 creates a valid booking
  await runTest('6. Customer creates a booking (201 Created with pending status and booking code)', async () => {
    const res = await request('/bookings', {
      method: 'POST',
      headers: { Authorization: `Bearer ${customer1Token}` },
      body: JSON.stringify({
        turf_id: turfId,
        date: bookingDate,
        start_time: '18:00:00',
      }),
    })
    assert(res.status === 201, `Expected 201, got ${res.status}: ${res.body?.message}`)
    assert(res.body.status === 'success', 'Expected success status')
    assert(res.body.booking?.id, 'Expected booking id')
    assert(res.body.booking?.booking_code?.startsWith('BMS-'), 'Expected booking code starting with BMS-')
    assert(res.body.booking?.booking_status === 'pending', 'Expected initial status pending')
    assert(res.body.booking?.total_amount === 1200, `Expected total_amount 1200, got ${res.body.booking?.total_amount}`)
    firstBookingId = res.body.booking.id
    createdBookingIds.push(firstBookingId)
  })

  // TEST 7: Booked slot is now unavailable in slot availability query
  await runTest('7. Booked slot is excluded from available slots in GET /slots', async () => {
    const res = await request(`/turfs/${turfId}/slots?date=${bookingDate}`)
    assert(res.status === 200, `Expected 200, got ${res.status}`)
    const bookedSlot = res.body.slots.find((s) => s.start_time === '18:00:00')
    assert(bookedSlot, 'Expected to find slot at 18:00:00')
    assert(bookedSlot.is_available === false, 'Slot at 18:00:00 must be marked unavailable')
    assert(bookedSlot.status === 'booked', 'Slot status must be booked')
  })

  // TEST 8: Double-booking prevention - Customer 2 tries to book the same slot
  await runTest('8. Double-booking prevention: Second booking for same slot is rejected (409 Conflict)', async () => {
    const res = await request('/bookings', {
      method: 'POST',
      headers: { Authorization: `Bearer ${customer2Token}` },
      body: JSON.stringify({
        turf_id: turfId,
        date: bookingDate,
        start_time: '18:00:00',
      }),
    })
    assert(res.status === 409, `Expected 409 Conflict, got ${res.status}: ${res.body?.message}`)
    assert(res.body.status === 'error', 'Expected error status')
  })

  // TEST 9: Concurrent booking race condition simulation
  await runTest('9. Concurrent booking race condition: Only one booking succeeds under simultaneous requests', async () => {
    // Both customers fire simultaneous requests for 19:00:00 slot
    const slotToRace = '19:00:00'
    const [raceRes1, raceRes2] = await Promise.all([
      request('/bookings', {
        method: 'POST',
        headers: { Authorization: `Bearer ${customer1Token}` },
        body: JSON.stringify({
          turf_id: turfId,
          date: bookingDate,
          start_time: slotToRace,
        }),
      }),
      request('/bookings', {
        method: 'POST',
        headers: { Authorization: `Bearer ${customer2Token}` },
        body: JSON.stringify({
          turf_id: turfId,
          date: bookingDate,
          start_time: slotToRace,
        }),
      }),
    ])

    const statuses = [raceRes1.status, raceRes2.status].sort()
    assert(
      statuses[0] === 201 && statuses[1] === 409,
      `Expected one 201 and one 409, got ${statuses[0]} and ${statuses[1]}`
    )

    // Store successful booking id for cleanup
    const successfulRes = raceRes1.status === 201 ? raceRes1 : raceRes2
    if (successfulRes.body?.booking?.id) {
      createdBookingIds.push(successfulRes.body.booking.id)
    }
  })

  // TEST 10: Customer can view their booking history in /my-bookings
  await runTest('10. Customer retrieves their own booking history via /api/bookings/my-bookings', async () => {
    const res = await request('/bookings/my-bookings', {
      headers: { Authorization: `Bearer ${customer1Token}` },
    })
    assert(res.status === 200, `Expected 200, got ${res.status}`)
    assert(res.body.status === 'success', 'Expected success status')
    assert(Array.isArray(res.body.bookings), 'Expected bookings array')
    assert(res.body.bookings.length >= 1, 'Expected at least 1 booking for customer 1')
    const found = res.body.bookings.find((b) => b.id === firstBookingId)
    assert(found, `Expected to find booking ${firstBookingId}`)
    assert(found.turf_name === 'Champion Arena Indiranagar', 'Expected matching turf name')
    assert(found.booking_status === 'pending', 'Expected pending status')
  })

  // TEST 11: Owner retrieves bookings for their turf
  await runTest('11. Turf owner retrieves bookings for their arena via /owner/my-turf-bookings', async () => {
    const res = await request('/bookings/owner/my-turf-bookings', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    })
    assert(res.status === 200, `Expected 200, got ${res.status}`)
    assert(res.body.status === 'success', 'Expected success status')
    assert(Array.isArray(res.body.bookings), 'Expected bookings array')
    assert(res.body.bookings.length >= 2, 'Expected at least 2 bookings for owner 1')
    assert(res.body.bookings[0].customer_name, 'Expected customer_name in owner booking view')
    assert(res.body.bookings[0].customer_phone, 'Expected customer_phone in owner booking view')
  })

  // TEST 12: Other turf owner does not see these bookings
  await runTest('12. Unauthorized turf owner cannot access bookings of another owner turf', async () => {
    const res = await request('/bookings/owner/my-turf-bookings', {
      headers: { Authorization: `Bearer ${otherOwnerToken}` },
    })
    assert(res.status === 200, `Expected 200, got ${res.status}`)
    assert(res.body.bookings.length === 0, 'Other owner must have 0 bookings')
  })

  // Cleanup
  console.log('\n🧹 Cleaning up test artifacts from database...')
  if (createdBookingIds.length > 0) {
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

  await pool.end()
  process.exit(failedCount > 0 ? 1 : 0)
}

runBookingTestSuite().catch((err) => {
  console.error('Fatal test error:', err)
  process.exit(1)
})
