import pool from '../config/db.js'

const BASE_URL = process.env.TEST_API_URL || 'http://127.0.0.1:5000/api'

let passedCount = 0
let failedCount = 0
const createdUserIds = []
const createdTurfIds = []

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

async function runTurfTestSuite() {
  console.log('\n======================================================')
  console.log('🏟️  Running Turf Listing System API Test Suite')
  console.log('======================================================\n')

  const uniqueId = Date.now()
  const phoneSuffix = String(uniqueId).slice(-8)
  const customerEmail = `turf_cust_${uniqueId}@example.com`
  const ownerEmail = `turf_own_${uniqueId}@example.com`
  const otherOwnerEmail = `other_own_${uniqueId}@example.com`

  let customerToken = null
  let ownerToken = null
  let otherOwnerToken = null
  let createdTurfId = null

  // Setup: Register Customer
  const custRes = await request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      full_name: 'Test Customer',
      email: customerEmail,
      phone: `98${phoneSuffix}`,
      password: 'password123',
      role: 'customer',
    }),
  })
  customerToken = custRes.body.token
  createdUserIds.push(custRes.body.user.id)

  // Setup: Register Turf Owner
  const ownRes = await request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      full_name: 'Turf Owner 1',
      email: ownerEmail,
      phone: `97${phoneSuffix}`,
      password: 'password123',
      role: 'owner',
      business_name: 'KickOff Sports Arena',
      business_address: 'Indiranagar, Bangalore',
    }),
  })
  ownerToken = ownRes.body.token
  createdUserIds.push(ownRes.body.user.id)

  // Setup: Register Second Turf Owner (for ownership tests)
  const otherOwnRes = await request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      full_name: 'Turf Owner 2',
      email: otherOwnerEmail,
      phone: `96${phoneSuffix}`,
      password: 'password123',
      role: 'owner',
      business_name: 'Velocity Arena',
    }),
  })
  otherOwnerToken = otherOwnRes.body.token
  createdUserIds.push(otherOwnRes.body.user.id)

  // Approve Owner 1 so they can create turfs in tests
  await pool.query(
    'UPDATE turf_owners SET approval_status = "approved" WHERE user_id = ?',
    [ownRes.body.user.id]
  )

  // TEST 1: Public listing endpoint responds
  await runTest('1. Public GET /api/turfs returns success status', async () => {
    const res = await request('/turfs')
    assert(res.status === 200, `Expected 200, got ${res.status}`)
    assert(res.body.status === 'success', 'Expected success status')
    assert(Array.isArray(res.body.turfs), 'Expected turfs array')
  })

  // TEST 2: Customer cannot create a turf (Role check)
  await runTest('2. Customer cannot create a turf (403 Forbidden)', async () => {
    const res = await request('/turfs', {
      method: 'POST',
      headers: { Authorization: `Bearer ${customerToken}` },
      body: JSON.stringify({
        name: 'Unauthorized Turf',
        address: 'MG Road',
        city: 'Bangalore',
        state: 'Karnataka',
        pincode: '560001',
        latitude: 12.9716,
        longitude: 77.5946,
        sports_supported: 'Football',
        price_per_hour: 1200,
      }),
    })
    assert(res.status === 403, `Expected 403 for Customer, got ${res.status}`)
  })

  // TEST 3: Turf Owner creates turf (starts as pending)
  await runTest('3. Turf Owner creates turf (creates with pending approval)', async () => {
    const res = await request('/turfs', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({
        name: 'KickOff Arena Indiranagar',
        description: 'FIFA standard 7v7 artificial turf with LED floodlights.',
        address: '12th Main, Indiranagar',
        city: 'Bangalore',
        state: 'Karnataka',
        pincode: '560038',
        latitude: 12.9784,
        longitude: 77.6408,
        sports_supported: ['Football', 'Box Cricket'],
        price_per_hour: 1500,
        opening_time: '06:00:00',
        closing_time: '23:00:00',
        amenities: ['Floodlights', 'Parking', 'Changing Room', 'Drinking Water'],
        images: [
          'https://images.unsplash.com/photo-1529900245534-5e1ba420d2c0?w=800',
          'https://images.unsplash.com/photo-1551958219-acbc608c6377?w=800',
        ],
      }),
    })

    assert(res.status === 201, `Expected 201, got ${res.status}`)
    assert(res.body.status === 'success', 'Expected success status')
    assert(res.body.turf.approval_status === 'pending', 'Must start as pending')
    createdTurfId = res.body.turf.id
    createdTurfIds.push(createdTurfId)
  })

  // TEST 4: Pending turf must NOT appear in public listing
  await runTest('4. Pending turf is NOT visible in public GET /api/turfs', async () => {
    const res = await request('/turfs')
    assert(res.status === 200, `Expected 200, got ${res.status}`)
    const found = res.body.turfs.find((t) => t.id === createdTurfId)
    assert(!found, 'Pending turf must not appear in public listing')
  })

  // TEST 5: Owner can view their own pending turf
  await runTest('5. Owner can view their own pending turf via my-turfs and by ID', async () => {
    // 5a: Owner's list
    const myTurfsRes = await request('/turfs/owner/my-turfs', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    })
    assert(myTurfsRes.status === 200, `Expected 200, got ${myTurfsRes.status}`)
    const foundInOwner = myTurfsRes.body.turfs.find((t) => t.id === createdTurfId)
    assert(Boolean(foundInOwner), 'Turf should be in owner list')
    assert(foundInOwner.approval_status === 'pending', 'Should show pending status')

    // 5b: Single view with owner token
    const singleRes = await request(`/turfs/${createdTurfId}`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    })
    assert(singleRes.status === 200, `Owner should view pending turf by ID, got ${singleRes.status}`)
    assert(singleRes.body.turf.name === 'KickOff Arena Indiranagar', 'Name matches')
    assert(Array.isArray(singleRes.body.turf.images), 'Images should be populated')
  })

  // TEST 6: Public / Unauthenticated cannot view pending turf by ID
  await runTest('6. Public user cannot view pending turf by ID (404 Not Found)', async () => {
    const res = await request(`/turfs/${createdTurfId}`)
    assert(res.status === 404, `Expected 404 for unapproved turf, got ${res.status}`)
  })

  // TEST 7: Simulate Admin Approval in database
  await runTest('7. Approved turf becomes visible publicly with filters', async () => {
    // Update approval_status to 'approved'
    await pool.query('UPDATE turfs SET approval_status = "approved" WHERE id = ?', [
      createdTurfId,
    ])

    // Query publicly
    const resPublic = await request('/turfs')
    assert(resPublic.status === 200, `Expected 200, got ${resPublic.status}`)
    const found = resPublic.body.turfs.find((t) => t.id === createdTurfId)
    assert(Boolean(found), 'Approved turf must now appear in public listing')

    // Filter by city: Bangalore
    const resCityMatch = await request('/turfs?city=Bangalore')
    assert(resCityMatch.body.turfs.some((t) => t.id === createdTurfId), 'Matches city filter')

    // Filter by city: Delhi (should not match)
    const resCityNoMatch = await request('/turfs?city=Delhi')
    assert(!resCityNoMatch.body.turfs.some((t) => t.id === createdTurfId), 'Excludes non-matching city')

    // Filter by sport: Football
    const resSport = await request('/turfs?sport=Football')
    assert(resSport.body.turfs.some((t) => t.id === createdTurfId), 'Matches sport filter')

    // Filter by price
    const resPriceMatch = await request('/turfs?minPrice=1000&maxPrice=2000')
    assert(resPriceMatch.body.turfs.some((t) => t.id === createdTurfId), 'Matches price filter')

    const resPriceHigh = await request('/turfs?minPrice=5000')
    assert(!resPriceHigh.body.turfs.some((t) => t.id === createdTurfId), 'Excludes out of range price')
  })

  // TEST 8: Owner updates their turf
  await runTest('8. Turf Owner updates their turf listing (PUT /api/turfs/:id)', async () => {
    const res = await request(`/turfs/${createdTurfId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({
        price_per_hour: 1800,
        description: 'Updated description: Added new locker room facilities.',
      }),
    })

    assert(res.status === 200, `Expected 200, got ${res.status}`)
    assert(res.body.turf.price_per_hour === 1800, 'Price should be updated to 1800')
  })

  // TEST 9: Unauthorized owner cannot update someone else's turf
  await runTest('9. Other owner cannot update someone else’s turf (403 Forbidden)', async () => {
    const res = await request(`/turfs/${createdTurfId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${otherOwnerToken}` },
      body: JSON.stringify({
        price_per_hour: 9999,
      }),
    })

    assert(res.status === 403, `Expected 403, got ${res.status}`)
  })

  // CLEANUP
  console.log('\n🧹 Cleaning up test turfs and accounts from database...')
  if (createdTurfIds.length > 0) {
    const placeholders = createdTurfIds.map(() => '?').join(',')
    await pool.query(`DELETE FROM turfs WHERE id IN (${placeholders})`, createdTurfIds)
  }
  if (createdUserIds.length > 0) {
    const placeholders = createdUserIds.map(() => '?').join(',')
    await pool.query(`DELETE FROM users WHERE id IN (${placeholders})`, createdUserIds)
  }
  console.log(`   Cleaned test artifacts successfully.`)

  console.log('\n======================================================')
  console.log(`📊 Turf Test Results: ${passedCount} PASSED, ${failedCount} FAILED`)
  console.log('======================================================\n')

  await pool.end()

  if (failedCount > 0) {
    process.exit(1)
  }
}

runTurfTestSuite().catch((err) => {
  console.error('Test suite runner crashed:', err)
  process.exit(1)
})
