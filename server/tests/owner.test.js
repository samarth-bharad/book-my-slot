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

async function runOwnerTestSuite() {
  console.log('\n======================================================')
  console.log('🏟️  Running Owner Dashboard & Turf Management Test Suite')
  console.log('======================================================\n')

  const uniqueId = Date.now()
  const phoneSuffix = String(uniqueId).slice(-8)
  const pendingOwnerEmail = `own_pending_${uniqueId}@example.com`
  const approvedOwnerEmail = `own_approved_${uniqueId}@example.com`
  const otherOwnerEmail = `own_other_${uniqueId}@example.com`

  let pendingToken = null
  let approvedToken = null
  let otherToken = null
  let approvedOwnerUserId = null
  let createdTurfId = null

  // Setup: Register Pending Turf Owner
  const pendingRes = await request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      full_name: 'Pending Owner',
      email: pendingOwnerEmail,
      phone: `91${phoneSuffix}`,
      password: 'password123',
      role: 'owner',
      business_name: 'Pending Sports Hub',
      business_address: 'Koramangala, Bangalore',
    }),
  })
  assert(pendingRes.status === 201, `Failed to register pending owner: ${pendingRes.body?.message}`)
  pendingToken = pendingRes.body.token
  createdUserIds.push(pendingRes.body.user.id)

  // Setup: Register Approved Turf Owner
  const approvedRes = await request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      full_name: 'Approved Owner',
      email: approvedOwnerEmail,
      phone: `92${phoneSuffix}`,
      password: 'password123',
      role: 'owner',
      business_name: 'Apex Sports Arena',
      business_address: 'HSR Layout, Bangalore',
    }),
  })
  assert(approvedRes.status === 201, `Failed to register approved owner: ${approvedRes.body?.message}`)
  approvedToken = approvedRes.body.token
  approvedOwnerUserId = approvedRes.body.user.id
  createdUserIds.push(approvedRes.body.user.id)

  // Manually approve Owner 2 in DB
  await pool.query(
    'UPDATE turf_owners SET approval_status = "approved" WHERE user_id = ?',
    [approvedOwnerUserId]
  )

  // Setup: Register Third Owner (for ownership tests)
  const otherRes = await request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      full_name: 'Other Owner',
      email: otherOwnerEmail,
      phone: `93${phoneSuffix}`,
      password: 'password123',
      role: 'owner',
      business_name: 'Rival Sports Club',
      business_address: 'Whitefield, Bangalore',
    }),
  })
  assert(otherRes.status === 201, `Failed to register other owner: ${otherRes.body?.message}`)
  otherToken = otherRes.body.token
  createdUserIds.push(otherRes.body.user.id)

  // TEST 1: Pending owner cannot access Owner Dashboard
  await runTest('1. Pending owner receives 403 when accessing /owner/dashboard', async () => {
    const res = await request('/turfs/owner/dashboard', {
      headers: { Authorization: `Bearer ${pendingToken}` },
    })
    assert(res.status === 403, `Expected 403, got ${res.status}`)
    assert(res.body.status === 'error', 'Expected error status')
  })

  // TEST 2: Pending owner cannot create turf
  await runTest('2. Pending owner receives 403 when creating turf', async () => {
    const res = await request('/turfs', {
      method: 'POST',
      headers: { Authorization: `Bearer ${pendingToken}` },
      body: JSON.stringify({
        name: 'Pending Arena',
        address: '100 Feet Rd',
        city: 'Bangalore',
        state: 'Karnataka',
        pincode: '560034',
        latitude: 12.9352,
        longitude: 77.6245,
        sports_supported: 'Football',
        price_per_hour: 1200,
      }),
    })
    assert(res.status === 403, `Expected 403, got ${res.status}`)
    assert(res.body.message?.includes('pending approval'), `Expected pending message, got: ${res.body.message}`)
  })

  // TEST 3: Approved owner can access Owner Dashboard
  await runTest('3. Approved owner accesses /owner/dashboard with real statistics', async () => {
    const res = await request('/turfs/owner/dashboard', {
      headers: { Authorization: `Bearer ${approvedToken}` },
    })
    assert(res.status === 200, `Expected 200, got ${res.status}`)
    assert(res.body.status === 'success', 'Expected success status')
    assert(typeof res.body.stats?.totalTurfs === 'number', 'Expected stats.totalTurfs number')
    assert(typeof res.body.stats?.approvedTurfs === 'number', 'Expected stats.approvedTurfs number')
    assert(typeof res.body.stats?.pendingTurfs === 'number', 'Expected stats.pendingTurfs number')
    assert(typeof res.body.stats?.rejectedTurfs === 'number', 'Expected stats.rejectedTurfs number')
    assert(typeof res.body.stats?.totalBookings === 'number', 'Expected stats.totalBookings number')
  })

  // TEST 4: Approved owner can create a new turf listing
  await runTest('4. Approved owner creates a turf listing with amenities and image', async () => {
    const res = await request('/turfs', {
      method: 'POST',
      headers: { Authorization: `Bearer ${approvedToken}` },
      body: JSON.stringify({
        name: 'Apex Green Turf HSR',
        description: 'Premium FIFA certified artificial turf.',
        address: 'Sector 2, 27th Main Rd',
        city: 'Bangalore',
        state: 'Karnataka',
        pincode: '560102',
        latitude: 12.9116,
        longitude: 77.6446,
        sports_supported: ['Football', 'Cricket'],
        price_per_hour: 1500,
        slot_duration_minutes: 60,
        opening_time: '06:00:00',
        closing_time: '23:00:00',
        amenities: ['Parking', 'Washroom', 'Floodlights', 'Drinking Water'],
        images: [
          { url: '/uploads/turfs/sample-turf-1.jpg', is_cover: true, caption: 'Main pitch' },
          { url: '/uploads/turfs/sample-turf-2.jpg', is_cover: false, caption: 'Changing room' },
        ],
      }),
    })
    assert(res.status === 201, `Expected 201, got ${res.status}: ${res.body?.message}`)
    assert(res.body.turf?.id, 'Expected turf id')
    assert(res.body.turf?.approval_status === 'pending', 'Expected newly created turf to be pending')
    createdTurfId = res.body.turf.id
    createdTurfIds.push(createdTurfId)
  })

  // TEST 5: Owner can view their own turfs in /owner/my-turfs
  await runTest('5. Owner lists their turfs via /owner/my-turfs', async () => {
    const res = await request('/turfs/owner/my-turfs', {
      headers: { Authorization: `Bearer ${approvedToken}` },
    })
    assert(res.status === 200, `Expected 200, got ${res.status}`)
    assert(res.body.status === 'success', 'Expected success status')
    assert(Array.isArray(res.body.turfs), 'Expected turfs array')
    const found = res.body.turfs.find((t) => t.id === createdTurfId)
    assert(found, `Expected created turf ${createdTurfId} to be in owner's turfs list`)
    assert(found.approval_status === 'pending', 'Expected turf status to be pending')
  })

  // TEST 6: Pending turf is NOT visible publicly
  await runTest('6. Pending turf is not visible in public GET /api/turfs', async () => {
    const res = await request('/turfs')
    assert(res.status === 200, `Expected 200, got ${res.status}`)
    const found = res.body.turfs.find((t) => t.id === createdTurfId)
    assert(!found, 'Pending turf must not appear in public listing')
  })

  // TEST 7: Owner can toggle active/inactive status
  await runTest('7. Owner can toggle active/inactive status', async () => {
    const res = await request(`/turfs/${createdTurfId}/toggle-active`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${approvedToken}` },
    })
    assert(res.status === 200, `Expected 200, got ${res.status}`)
    assert(res.body.turf?.is_active === false, 'Expected is_active to toggle to false')

    // Toggle back to active
    const res2 = await request(`/turfs/${createdTurfId}/toggle-active`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${approvedToken}` },
    })
    assert(res2.status === 200, `Expected 200, got ${res2.status}`)
    assert(res2.body.turf?.is_active === true, 'Expected is_active to toggle back to true')
  })

  // TEST 8: Another owner cannot toggle active status
  await runTest('8. Unauthorized owner cannot toggle status of another owner turf (403)', async () => {
    const res = await request(`/turfs/${createdTurfId}/toggle-active`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${otherToken}` },
    })
    assert(res.status === 403, `Expected 403, got ${res.status}`)
  })

  // TEST 9: Owner can edit turf details
  await runTest('9. Owner can edit turf details (resets status to pending)', async () => {
    // First simulate admin approving the turf
    await pool.query('UPDATE turfs SET approval_status = "approved" WHERE id = ?', [createdTurfId])

    const res = await request(`/turfs/${createdTurfId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${approvedToken}` },
      body: JSON.stringify({
        name: 'Apex Green Arena HSR (Updated)',
        price_per_hour: 1600,
        slot_duration_minutes: 90,
      }),
    })
    assert(res.status === 200, `Expected 200, got ${res.status}`)
    assert(res.body.turf?.price_per_hour === 1600, 'Expected price to update to 1600')
    assert(res.body.turf?.approval_status === 'pending', 'Editing turf must reset approval_status to pending')
  })

  // TEST 10: Another owner cannot edit turf
  await runTest('10. Unauthorized owner cannot edit another owner turf (403)', async () => {
    const res = await request(`/turfs/${createdTurfId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${otherToken}` },
      body: JSON.stringify({
        name: 'Hacked Turf Name',
      }),
    })
    assert(res.status === 403, `Expected 403, got ${res.status}`)
  })

  // TEST 11: Upload turf images endpoint
  await runTest('11. Owner can upload images via multipart /upload-images', async () => {
    const form = new FormData()
    const dummyBlob = new Blob(['sample-jpeg-image-binary-data'], { type: 'image/jpeg' })
    form.append('images', dummyBlob, 'test-turf-photo.jpg')

    const response = await fetch(`${BASE_URL}/turfs/upload-images`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${approvedToken}`,
      },
      body: form,
    })

    const body = await response.json()
    assert(response.status === 200, `Expected 200, got ${response.status}: ${body?.message}`)
    assert(body.status === 'success', 'Expected success status')
    assert(Array.isArray(body.files) && body.files.length === 1, 'Expected 1 file uploaded')
    assert(body.files[0].url.startsWith('/uploads/turfs/'), 'Expected file url to start with /uploads/turfs/')
  })

  // Cleanup created test records
  console.log('\n🧹 Cleaning up test artifacts from database...')
  if (createdTurfIds.length > 0) {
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

runOwnerTestSuite().catch((err) => {
  console.error('Fatal test error:', err)
  process.exit(1)
})
