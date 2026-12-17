import pool from '../config/db.js'
import app from '../server.js'
import { setEmailTransportForTesting } from '../services/emailService.js'

let server = null
let BASE_URL = process.env.TEST_API_URL || null


// Test runner helper
let passedCount = 0
let failedCount = 0
const createdUserIds = []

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

function assert(condition, message) {
  if (!condition) {
    throw new Error(message || 'Assertion failed')
  }
}

async function request(endpoint, options = {}) {
  const url = `${BASE_URL}${endpoint}`
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  })

  let body = null
  try {
    body = await response.json()
  } catch {
    body = null
  }

  return { status: response.status, body }
}

async function startTestSuite() {
  if (!BASE_URL) {
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const { port } = server.address()
        BASE_URL = `http://127.0.0.1:${port}/api/auth`
        resolve()
      })
    })
  }

  setEmailTransportForTesting(async () => ({
    sent: true,
    configured: true,
    messageId: 'auth-test-mock',
  }))

  console.log('\n======================================================')
  console.log('🧪 Running Authentication & RBAC API Test Suite')
  console.log('======================================================\n')

  const uniqueId = Date.now()
  const customerEmail = `customer_${uniqueId}@example.com`
  const ownerEmail = `owner_${uniqueId}@example.com`
  let customerToken = null
  let ownerToken = null

  // TEST 1: Customer Registration
  await runTest('1. Register Customer with valid details', async () => {
    const res = await request('/register', {
      method: 'POST',
      body: JSON.stringify({
        full_name: 'Rahul Sharma',
        email: customerEmail,
        phone: '9876543210',
        password: 'securePassword123',
        role: 'customer',
      }),
    })

    assert(res.status === 201, `Expected status 201, got ${res.status}`)
    assert(res.body.status === 'success', 'Expected success status')
    assert(Boolean(res.body.token), 'Expected JWT token in response')
    assert(res.body.user.email === customerEmail, 'Email should match')
    assert(res.body.user.role === 'customer', 'Role should be customer')
    assert(!res.body.user.password_hash, 'Must never return password_hash')
    assert(!res.body.user.password, 'Must never return plaintext password')

    customerToken = res.body.token
    createdUserIds.push(res.body.user.id)
  })

  // TEST 2: Prevent Admin Public Registration
  await runTest('2. Reject public registration attempt with admin role', async () => {
    const res = await request('/register', {
      method: 'POST',
      body: JSON.stringify({
        full_name: 'Hacker Admin',
        email: `admin_hack_${uniqueId}@example.com`,
        password: 'password123',
        role: 'admin',
      }),
    })

    assert(res.status === 400, `Expected status 400, got ${res.status}`)
    assert(res.body.status === 'error', 'Expected error status')
    assert(
      res.body.message.includes('Admin accounts cannot be created'),
      `Unexpected error message: ${res.body.message}`
    )
  })

  // TEST 3: Duplicate Email Check
  await runTest('3. Reject registration with already existing email', async () => {
    const res = await request('/register', {
      method: 'POST',
      body: JSON.stringify({
        full_name: 'Duplicate Rahul',
        email: customerEmail,
        password: 'anotherPassword',
      }),
    })

    assert(res.status === 409, `Expected status 409 Conflict, got ${res.status}`)
    assert(
      res.body.message.includes('already exists'),
      `Expected duplicate email message, got: ${res.body.message}`
    )
  })

  // TEST 4: Input Validations
  await runTest('4. Validate inputs (short password, invalid email format)', async () => {
    // Short password
    const resShortPass = await request('/register', {
      method: 'POST',
      body: JSON.stringify({
        full_name: 'Short Pass User',
        email: `short_${uniqueId}@example.com`,
        password: '123',
      }),
    })
    assert(resShortPass.status === 400, `Expected 400 for short password, got ${resShortPass.status}`)

    // Invalid email
    const resBadEmail = await request('/register', {
      method: 'POST',
      body: JSON.stringify({
        full_name: 'Bad Email User',
        email: 'invalid-email-format',
        password: 'validPassword123',
      }),
    })
    assert(resBadEmail.status === 400, `Expected 400 for invalid email, got ${resBadEmail.status}`)
  })

  // TEST 4b: Indian Mobile Number Format Validation
  await runTest('4b. Reject invalid Indian mobile numbers (e.g. invalid prefix, wrong length)', async () => {
    // Non-Indian mobile starting digit
    const resBadPrefix = await request('/register', {
      method: 'POST',
      body: JSON.stringify({
        full_name: 'Invalid Phone User',
        email: `bad_phone_${uniqueId}@example.com`,
        phone: '1234567890',
        password: 'password123',
      }),
    })
    assert(resBadPrefix.status === 400, `Expected 400 for bad phone prefix, got ${resBadPrefix.status}`)
    assert(resBadPrefix.body.field === 'phone', 'Expected field to be phone')

    // Invalid length (9 digits)
    const resShortPhone = await request('/register', {
      method: 'POST',
      body: JSON.stringify({
        full_name: 'Short Phone User',
        email: `short_phone_${uniqueId}@example.com`,
        phone: '987654321',
        password: 'password123',
      }),
    })
    assert(resShortPhone.status === 400, `Expected 400 for short phone, got ${resShortPhone.status}`)
  })

  // TEST 4c: Duplicate Phone Check
  await runTest('4c. Reject registration with already existing phone number', async () => {
    // Try registering with same phone as Test 1 ('9876543210') but with +91 prefix
    const resDupPhone = await request('/register', {
      method: 'POST',
      body: JSON.stringify({
        full_name: 'Duplicate Phone User',
        email: `unique_dup_${uniqueId}@example.com`,
        phone: '+919876543210',
        password: 'password123',
      }),
    })

    assert(resDupPhone.status === 409, `Expected 409 Conflict for duplicate phone, got ${resDupPhone.status}`)
    assert(resDupPhone.body.field === 'phone', 'Expected error field to be phone')
    assert(
      resDupPhone.body.message.includes('already exists'),
      `Expected duplicate message, got: ${resDupPhone.body.message}`
    )
  })

  // TEST 4d: Accept +91 formatted Indian Mobile Number
  await runTest('4d. Accept registration with +91 prefix and normalize phone', async () => {
    const resPrefixPhone = await request('/register', {
      method: 'POST',
      body: JSON.stringify({
        full_name: 'Prefix Phone User',
        email: `prefix_${uniqueId}@example.com`,
        phone: '+91 9988776655',
        password: 'password123',
      }),
    })

    assert(resPrefixPhone.status === 201, `Expected 201 Created, got ${resPrefixPhone.status}`)
    assert(resPrefixPhone.body.user.phone === '9988776655', 'Phone must be normalized to 10 digits')
    createdUserIds.push(resPrefixPhone.body.user.id)
  })

  // TEST 5: Turf Owner Registration
  await runTest('5. Register Turf Owner with business profile', async () => {
    const res = await request('/register', {
      method: 'POST',
      body: JSON.stringify({
        full_name: 'Vikram Patel',
        email: ownerEmail,
        phone: '9123456780',
        password: 'ownerPassword123',
        role: 'owner',
        business_name: 'Apex Turf Arena',
        business_address: '100 Ring Road, Bangalore',
      }),
    })

    assert(res.status === 201, `Expected status 201, got ${res.status}`)
    assert(res.body.user.role === 'owner', 'Role should be owner')
    assert(Boolean(res.body.user.owner), 'Owner profile should be present')
    assert(res.body.user.owner.business_name === 'Apex Turf Arena', 'Business name should match')
    assert(res.body.user.owner.approval_status === 'pending', 'Approval status must start as pending')

    ownerToken = res.body.token
    createdUserIds.push(res.body.user.id)
  })

  // TEST 6: Login with Valid Credentials
  await runTest('6. Login with correct credentials', async () => {
    const res = await request('/login', {
      method: 'POST',
      body: JSON.stringify({
        email: customerEmail,
        password: 'securePassword123',
      }),
    })

    assert(res.status === 200, `Expected status 200, got ${res.status}`)
    assert(res.body.status === 'success', 'Expected success status')
    assert(Boolean(res.body.token), 'Token should be returned')
    assert(res.body.user.email === customerEmail, 'Email should match')
  })

  // TEST 7: Login with Incorrect Password
  await runTest('7. Reject login with wrong password', async () => {
    const res = await request('/login', {
      method: 'POST',
      body: JSON.stringify({
        email: customerEmail,
        password: 'wrongPasswordHere',
      }),
    })

    assert(res.status === 401, `Expected status 401, got ${res.status}`)
    assert(res.body.message === 'Invalid email or password.', 'Generic error message expected')
  })

  // TEST 8: Protected Route GET /api/auth/me with Token
  await runTest('8. Access protected GET /api/auth/me with valid Bearer token', async () => {
    const res = await request('/me', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${customerToken}`,
      },
    })

    assert(res.status === 200, `Expected status 200, got ${res.status}`)
    assert(res.body.user.email === customerEmail, 'Profile email should match')
    assert(!res.body.user.password_hash, 'password_hash must never be exposed')
  })

  // TEST 9: Protected Route without Token, Null Token, Invalid Token, or Expired Token
  await runTest('9. Reject protected route with missing, null, invalid, or expired token', async () => {
    const resNoToken = await request('/me', { method: 'GET' })
    assert(resNoToken.status === 401, `Expected 401 for no token, got ${resNoToken.status}`)

    const resNullToken = await request('/me', {
      method: 'GET',
      headers: { Authorization: 'Bearer null' },
    })
    assert(resNullToken.status === 401, `Expected 401 for Bearer null, got ${resNullToken.status}`)

    const resInvalidToken = await request('/me', {
      method: 'GET',
      headers: {
        Authorization: 'Bearer invalid.token.string',
      },
    })
    assert(resInvalidToken.status === 401, `Expected 401 for invalid token, got ${resInvalidToken.status}`)

    const jwt = (await import('jsonwebtoken')).default
    const expiredToken = jwt.sign(
      { id: 999999, email: customerEmail, role: 'customer' },
      process.env.JWT_SECRET,
      { expiresIn: '-5s' }
    )
    const resExpired = await request('/me', {
      method: 'GET',
      headers: { Authorization: `Bearer ${expiredToken}` },
    })
    assert(resExpired.status === 401, `Expected 401 for expired token, got ${resExpired.status}`)
  })

  // TEST 10: Role-Based Access Control (RBAC)
  await runTest('10. Enforce role-based access control (Customer forbidden from Admin route)', async () => {
    // Customer attempts admin resource
    const resCustomer = await request('/admin-check', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${customerToken}`,
      },
    })
    assert(resCustomer.status === 403, `Expected 403 Forbidden, got ${resCustomer.status}`)

    // Create a temporary admin user directly in DB to verify admin access
    const adminEmail = `admin_temp_${uniqueId}@example.com`
    const [adminResult] = await pool.query(
      `INSERT INTO users (full_name, email, password_hash, role)
       VALUES ('System Admin', ?, 'hash_placeholder', 'admin')`,
      [adminEmail]
    )
    const adminId = adminResult.insertId
    createdUserIds.push(adminId)

    // Generate token for admin
    const jwt = (await import('jsonwebtoken')).default
    const adminToken = jwt.sign(
      { id: adminId, email: adminEmail, role: 'admin' },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    )

    const resAdmin = await request('/admin-check', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${adminToken}`,
      },
    })
    assert(resAdmin.status === 200, `Expected 200 for Admin, got ${resAdmin.status}`)
    assert(resAdmin.body.status === 'success', 'Admin check should succeed')
  })

  // CLEANUP: Clean up test accounts from database
  console.log('\n🧹 Cleaning up test accounts from database...')
  if (createdUserIds.length > 0) {
    const placeholders = createdUserIds.map(() => '?').join(',')
    await pool.query(`DELETE FROM users WHERE id IN (${placeholders})`, createdUserIds)
    console.log(`   Removed ${createdUserIds.length} test user records.`)
  }

  console.log('\n======================================================')
  console.log(`📊 Test Results: ${passedCount} PASSED, ${failedCount} FAILED`)
  console.log('======================================================\n')

  setEmailTransportForTesting(null)
  if (server) {
    await new Promise((resolve) => server.close(resolve))
  }
  await pool.end()

  if (failedCount > 0) {
    process.exit(1)
  }
}

startTestSuite().catch((err) => {
  console.error('Test suite runner crashed:', err)
  process.exit(1)
})
