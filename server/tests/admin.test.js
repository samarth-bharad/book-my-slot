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

async function runAdminTestSuite() {
  console.log('\n======================================================')
  console.log('🛡️  Running Admin Dashboard & Approval System Test Suite')
  console.log('======================================================\n')

  const uniqueId = Date.now()
  const phoneSuffix = String(uniqueId).slice(-8)
  const customerEmail = `adm_cust_${uniqueId}@example.com`
  const ownerEmail = `adm_own_${uniqueId}@example.com`
  const adminEmail = `adm_admin_${uniqueId}@example.com`

  let customerToken = null
  let ownerToken = null
  let ownerRecordId = null
  let adminToken = null
  let createdTurfId = null

  // 1. Setup: Register Customer
  const custRes = await request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      full_name: 'Regular Customer',
      email: customerEmail,
      phone: `91${phoneSuffix}`,
      password: 'password123',
      role: 'customer',
    }),
  })
  customerToken = custRes.body.token
  createdUserIds.push(custRes.body.user.id)

  // 2. Setup: Register Turf Owner
  const ownRes = await request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      full_name: 'Test Turf Owner',
      email: ownerEmail,
      phone: `92${phoneSuffix}`,
      password: 'password123',
      role: 'owner',
      business_name: 'Champions Turf Indiranagar',
      business_address: 'Indiranagar, Bangalore',
    }),
  })
  ownerToken = ownRes.body.token
  ownerRecordId = ownRes.body.user.owner.id
  createdUserIds.push(ownRes.body.user.id)

  // 3. Setup: Create Admin Account
  const bcrypt = (await import('bcryptjs')).default
  const jwt = (await import('jsonwebtoken')).default
  const salt = await bcrypt.genSalt(10)
  const passHash = await bcrypt.hash('AdminPassword123!', salt)

  const [adminInsert] = await pool.query(
    `INSERT INTO users (full_name, email, phone, password_hash, role, is_active)
     VALUES ('Test Administrator', ?, '9988776655', ?, 'admin', TRUE)`,
    [adminEmail, passHash]
  )
  const adminUserId = adminInsert.insertId
  createdUserIds.push(adminUserId)

  // Login as Admin to obtain valid JWT token
  const adminLoginRes = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: adminEmail,
      password: 'AdminPassword123!',
    }),
  })
  assert(adminLoginRes.status === 200, `Admin login failed: ${adminLoginRes.status}`)
  adminToken = adminLoginRes.body.token

  // TEST 1: Unauthenticated user rejected from admin APIs
  await runTest('1. Reject unauthenticated request to /api/admin/stats (401)', async () => {
    const res = await request('/admin/stats')
    assert(res.status === 401, `Expected 401, got ${res.status}`)
  })

  // TEST 2: Customer role rejected from admin APIs (403 Forbidden)
  await runTest('2. Customer cannot access /api/admin/stats (403 Forbidden)', async () => {
    const res = await request('/admin/stats', {
      headers: { Authorization: `Bearer ${customerToken}` },
    })
    assert(res.status === 403, `Expected 403 Forbidden for Customer, got ${res.status}`)
  })

  // TEST 3: Pending Turf Owner rejected from admin APIs (403 Forbidden)
  await runTest('3. Turf Owner cannot access /api/admin/stats (403 Forbidden)', async () => {
    const res = await request('/admin/stats', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    })
    assert(res.status === 403, `Expected 403 Forbidden for Turf Owner, got ${res.status}`)
  })

  // TEST 4: Admin retrieves real dashboard statistics
  await runTest('4. Admin retrieves real MySQL statistics from /api/admin/stats', async () => {
    const res = await request('/admin/stats', {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    assert(res.status === 200, `Expected 200, got ${res.status}`)
    assert(res.body.status === 'success', 'Expected success status')
    assert(typeof res.body.stats.totalUsers === 'number', 'totalUsers must be a number')
    assert(res.body.stats.totalUsers >= 3, 'Must have at least 3 users')
    assert(typeof res.body.stats.totalOwners === 'number', 'totalOwners must be a number')
    assert(typeof res.body.stats.pendingOwnerApprovals === 'number', 'pendingOwnerApprovals must be a number')
    assert(typeof res.body.stats.totalTurfs === 'number', 'totalTurfs must be a number')
  })

  // TEST 5: Admin retrieves turf owner applications
  await runTest('5. Admin retrieves owner applications from /api/admin/owners', async () => {
    const res = await request('/admin/owners', {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    assert(res.status === 200, `Expected 200, got ${res.status}`)
    assert(Array.isArray(res.body.owners), 'Expected owners array')
    const found = res.body.owners.find((o) => o.id === ownerRecordId)
    assert(Boolean(found), 'Newly registered owner must appear in owner applications')
    assert(found.owner_name === 'Test Turf Owner', 'Owner name must match')
    assert(found.approval_status === 'pending', 'Must start as pending')
  })

  // TEST 6: Admin approves a pending turf owner
  await runTest('6. Admin approves pending owner application (approval_status -> approved)', async () => {
    const res = await request(`/admin/owners/${ownerRecordId}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'approved' }),
    })
    assert(res.status === 200, `Expected 200, got ${res.status}`)
    assert(res.body.owner.approval_status === 'approved', 'Owner status must be approved')

    // Verify in database
    const [rows] = await pool.query('SELECT approval_status, approved_by FROM turf_owners WHERE id = ?', [ownerRecordId])
    assert(rows[0].approval_status === 'approved', 'DB approval_status must be approved')
    assert(rows[0].approved_by === adminUserId, 'DB approved_by must match admin ID')
  })

  // TEST 7: Admin rejects a turf owner with reason
  await runTest('7. Admin rejects owner application with reason (approval_status -> rejected)', async () => {
    const res = await request(`/admin/owners/${ownerRecordId}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'rejected', rejection_reason: 'Invalid proof of identity.' }),
    })
    assert(res.status === 200, `Expected 200, got ${res.status}`)
    assert(res.body.owner.approval_status === 'rejected', 'Status must be rejected')

    // Verify in database
    const [rows] = await pool.query('SELECT approval_status, rejection_reason FROM turf_owners WHERE id = ?', [ownerRecordId])
    assert(rows[0].approval_status === 'rejected', 'DB approval_status must be rejected')
    assert(rows[0].rejection_reason === 'Invalid proof of identity.', 'Rejection reason must match')

    // Restore to approved for subsequent turf creation tests
    await pool.query('UPDATE turf_owners SET approval_status = "approved" WHERE id = ?', [ownerRecordId])
  })

  // TEST 8: Create a turf under this owner
  await runTest('8. Turf Owner creates turf for admin review', async () => {
    const res = await request('/turfs', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({
        name: 'Indiranagar Arena Turf',
        description: 'Synthetic turf ground for multi-sport events.',
        address: '80 Feet Road, Indiranagar',
        city: 'Bangalore',
        state: 'Karnataka',
        pincode: '560038',
        latitude: 12.9716,
        longitude: 77.5946,
        sports_supported: ['Football', 'Cricket'],
        price_per_hour: 1200,
        opening_time: '06:00:00',
        closing_time: '23:00:00',
        amenities: ['Floodlights', 'Parking'],
      }),
    })
    assert(res.status === 201, `Expected 201, got ${res.status}`)
    assert(res.body.turf.approval_status === 'pending', 'New turf must start as pending')
    createdTurfId = res.body.turf.id
    createdTurfIds.push(createdTurfId)
  })

  // TEST 9: Pending turf is NOT visible publicly
  await runTest('9. Pending turf is NOT visible in public /api/turfs', async () => {
    const res = await request('/turfs')
    assert(res.status === 200, `Expected 200, got ${res.status}`)
    const found = res.body.turfs.find((t) => t.id === createdTurfId)
    assert(!found, 'Pending turf must not appear in public listing')
  })

  // TEST 10: Admin lists all submitted turfs
  await runTest('10. Admin retrieves submitted turfs from /api/admin/turfs', async () => {
    const res = await request('/admin/turfs', {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    assert(res.status === 200, `Expected 200, got ${res.status}`)
    const found = res.body.turfs.find((t) => t.id === createdTurfId)
    assert(Boolean(found), 'Created turf must appear in admin turf listings')
    assert(found.approval_status === 'pending', 'Must show pending status')
    assert(found.owner_business_name === 'Champions Turf Indiranagar', 'Owner business name must match')
  })

  // TEST 11: Admin approves turf listing
  await runTest('11. Admin approves turf listing (approval_status -> approved)', async () => {
    const res = await request(`/admin/turfs/${createdTurfId}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'approved' }),
    })
    assert(res.status === 200, `Expected 200, got ${res.status}`)
    assert(res.body.turf.approval_status === 'approved', 'Turf status must be approved')
  })

  // TEST 12: Approved active turf appears publicly
  await runTest('12. Approved active turf now appears in public /api/turfs', async () => {
    const res = await request('/turfs')
    assert(res.status === 200, `Expected 200, got ${res.status}`)
    const found = res.body.turfs.find((t) => t.id === createdTurfId)
    assert(Boolean(found), 'Approved active turf must now be visible in public listing')
    assert(found.id === createdTurfId, 'Turf ID must match')
  })

  // TEST 13: Admin rejects turf listing
  await runTest('13. Admin rejects turf listing (approval_status -> rejected)', async () => {
    const res = await request(`/admin/turfs/${createdTurfId}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'rejected', rejection_reason: 'Incomplete ground photos.' }),
    })
    assert(res.status === 200, `Expected 200, got ${res.status}`)
    assert(res.body.turf.approval_status === 'rejected', 'Status must be rejected')

    // Verify rejected turf is hidden from public listing
    const publicRes = await request('/turfs')
    const found = publicRes.body.turfs.find((t) => t.id === createdTurfId)
    assert(!found, 'Rejected turf must not appear in public listing')
  })

  // TEST 14: Non-admin users cannot call approval/rejection endpoints
  await runTest('14. Non-admin users cannot call approval/rejection endpoints (403)', async () => {
    const resCustomer = await request(`/admin/owners/${ownerRecordId}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${customerToken}` },
      body: JSON.stringify({ status: 'approved' }),
    })
    assert(resCustomer.status === 403, `Expected 403 for Customer, got ${resCustomer.status}`)

    const resOwner = await request(`/admin/turfs/${createdTurfId}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({ status: 'approved' }),
    })
    assert(resOwner.status === 403, `Expected 403 for Turf Owner, got ${resOwner.status}`)
  })

  // CLEANUP
  console.log('\n🧹 Cleaning up test artifacts from database...')
  if (createdTurfIds.length > 0) {
    const placeholders = createdTurfIds.map(() => '?').join(',')
    await pool.query(`DELETE FROM turfs WHERE id IN (${placeholders})`, createdTurfIds)
  }
  if (createdUserIds.length > 0) {
    const placeholders = createdUserIds.map(() => '?').join(',')
    await pool.query(`DELETE FROM users WHERE id IN (${placeholders})`, createdUserIds)
  }
  console.log('   Cleaned test artifacts successfully.')

  console.log('\n======================================================')
  console.log(`📊 Admin Test Results: ${passedCount} PASSED, ${failedCount} FAILED`)
  console.log('======================================================\n')

  await pool.end()

  if (failedCount > 0) {
    process.exit(1)
  }
}

runAdminTestSuite().catch((err) => {
  console.error('Admin test runner crashed:', err)
  process.exit(1)
})
