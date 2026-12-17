import crypto from 'crypto'
import pool from '../config/db.js'
import app from '../server.js'
import { setEmailTransportForTesting } from '../services/emailService.js'

let server = null
let BASE_URL = process.env.TEST_API_URL || null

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

function getFutureDate(daysAhead = 5) {
  const d = new Date()
  d.setDate(d.getDate() + daysAhead)
  return d.toISOString().slice(0, 10)
}

async function runEmailVerificationTests() {
  if (!BASE_URL) {
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const { port } = server.address()
        BASE_URL = `http://127.0.0.1:${port}/api`
        resolve()
      })
    })
  }

  const sentEmails = []
  setEmailTransportForTesting(async (payload) => {
    sentEmails.push(payload)
    return { sent: true, configured: true, messageId: `mock-${sentEmails.length}` }
  })

  console.log('\n======================================================')
  console.log('✉️  Running Email Verification System Test Suite')
  console.log('======================================================\n')

  const uniqueId = Date.now()
  const phoneSuffix = String(uniqueId).slice(-8)
  const customerEmail = `verify_cust_${uniqueId}@example.com`
  const ownerEmail = `verify_own_${uniqueId}@example.com`

  let customerToken = null
  let customerId = null
  let firstRawToken = null
  let latestRawToken = null
  let turfId = null

  // Setup: Create an approved turf to test unverified customer booking rejection
  const ownRes = await request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      full_name: 'Verify Test Owner',
      email: ownerEmail,
      phone: `95${phoneSuffix}`,
      password: 'password123',
      role: 'owner',
      business_name: 'Verify Sports Hub',
    }),
  })
  assert(ownRes.status === 201, `Failed owner register: ${ownRes.body?.message}`)
  createdUserIds.push(ownRes.body.user.id)
  await pool.query('UPDATE turf_owners SET approval_status = "approved" WHERE user_id = ?', [
    ownRes.body.user.id,
  ])

  const turfRes = await request('/turfs', {
    method: 'POST',
    headers: { Authorization: `Bearer ${ownRes.body.token}` },
    body: JSON.stringify({
      name: 'Verify Arena',
      address: 'HSR Layout',
      city: 'Bangalore',
      state: 'Karnataka',
      pincode: '560102',
      latitude: 12.91,
      longitude: 77.64,
      sports_supported: ['Football'],
      price_per_hour: 1000,
    }),
  })
  assert(turfRes.status === 201, 'Failed to create test turf')
  turfId = turfRes.body.turf.id
  createdTurfIds.push(turfId)
  await pool.query('UPDATE turfs SET approval_status = "approved", is_active = TRUE WHERE id = ?', [
    turfId,
  ])

  // TEST 1: Customer registration sends verification email & stores hashed token only
  await runTest('1. Customer registration triggers verification email and stores SHA-256 token hash', async () => {
    const res = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        full_name: 'Verify Customer',
        email: customerEmail,
        phone: `96${phoneSuffix}`,
        password: 'password123',
        role: 'customer',
      }),
    })
    assert(res.status === 201, `Expected 201, got ${res.status}: ${res.body?.message}`)
    assert(res.body.verification_email_sent === true, 'Expected verification_email_sent = true')
    assert(res.body.user.email_verified === false, 'New customer must start unverified')
    assert(!res.body.token_hash && !res.body.verification_token, 'Raw token must not be in response')

    customerId = res.body.user.id
    customerToken = res.body.token
    createdUserIds.push(customerId)

    const emailRecord = sentEmails.find((e) => e.to === customerEmail)
    assert(emailRecord && emailRecord.token, 'Verification email should have been dispatched')
    assert(emailRecord.verificationUrl.includes('/verify-email?token='), 'Email should include verify URL')
    firstRawToken = emailRecord.token

    // Check DB stores hash, not raw token
    const [dbRows] = await pool.query(
      'SELECT email_verified, email_verification_token_hash, email_verification_expires_at FROM users WHERE id = ?',
      [customerId]
    )
    const expectedHash = crypto.createHash('sha256').update(firstRawToken).digest('hex')
    assert(dbRows[0].email_verification_token_hash === expectedHash, 'DB must store SHA-256 hash')
    assert(dbRows[0].email_verification_token_hash !== firstRawToken, 'DB must NOT store raw token')
    assert(dbRows[0].email_verified === 0, 'DB email_verified must be 0')
  })

  // TEST 2: Unverified customer can log in and sees email_verified: false
  await runTest('2. Unverified customer can log in and sees email_verified = false', async () => {
    const res = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: customerEmail, password: 'password123' }),
    })
    assert(res.status === 200, `Expected 200, got ${res.status}`)
    assert(res.body.user.email_verified === false, 'Login user payload must include email_verified: false')
  })

  // TEST 3: Unverified customer is blocked from creating bookings
  await runTest('3. Unverified customer cannot create bookings (403 EMAIL_NOT_VERIFIED)', async () => {
    const res = await request('/bookings', {
      method: 'POST',
      headers: { Authorization: `Bearer ${customerToken}` },
      body: JSON.stringify({
        turf_id: turfId,
        date: getFutureDate(6),
        start_time: '10:00:00',
        end_time: '11:00:00',
      }),
    })
    assert(res.status === 403, `Expected 403, got ${res.status}`)
    assert(res.body.code === 'EMAIL_NOT_VERIFIED', `Expected EMAIL_NOT_VERIFIED, got ${res.body.code}`)
  })

  // TEST 4: Invalid verification token fails cleanly
  await runTest('4. Invalid verification token returns 400 error', async () => {
    const badFormat = await request('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token: 'not-a-valid-token' }),
    })
    assert(badFormat.status === 400, `Expected 400, got ${badFormat.status}`)

    const wrongHex = await request('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token: 'a'.repeat(64) }),
    })
    assert(wrongHex.status === 400, `Expected 400, got ${wrongHex.status}`)
  })

  // TEST 5: Expired verification token returns TOKEN_EXPIRED
  await runTest('5. Expired verification token is rejected with TOKEN_EXPIRED', async () => {
    // Set expiry to 5 minutes ago in DB
    await pool.query(
      'UPDATE users SET email_verification_expires_at = DATE_SUB(NOW(), INTERVAL 5 MINUTE) WHERE id = ?',
      [customerId]
    )

    const res = await request('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token: firstRawToken }),
    })
    assert(res.status === 400, `Expected 400, got ${res.status}`)
    assert(res.body.code === 'TOKEN_EXPIRED', `Expected TOKEN_EXPIRED, got ${res.body.code}`)
  })

  // TEST 6: Resend cooldown & valid resend
  await runTest('6. Resend verification enforces cooldown (429) and sends fresh token after cooldown', async () => {
    // Immediate resend right after registration should trigger 60s cooldown
    const tooSoon = await request('/auth/resend-verification', {
      method: 'POST',
      headers: { Authorization: `Bearer ${customerToken}` },
      body: JSON.stringify({}),
    })
    assert(tooSoon.status === 429, `Expected 429 cooldown, got ${tooSoon.status}`)
    assert(tooSoon.body.code === 'COOLDOWN_ACTIVE', 'Expected COOLDOWN_ACTIVE')

    // Move last_verification_sent_at back 2 minutes to simulate cooldown elapsed
    await pool.query(
      'UPDATE users SET last_verification_sent_at = DATE_SUB(NOW(), INTERVAL 2 MINUTE) WHERE id = ?',
      [customerId]
    )

    const resendOk = await request('/auth/resend-verification', {
      method: 'POST',
      headers: { Authorization: `Bearer ${customerToken}` },
      body: JSON.stringify({}),
    })
    assert(resendOk.status === 200, `Expected 200, got ${resendOk.status}: ${resendOk.body?.message}`)
    assert(resendOk.body.verification_email_sent === true, 'Expected email sent on resend')

    const latestEmail = sentEmails[sentEmails.length - 1]
    latestRawToken = latestEmail.token
    assert(latestRawToken && latestRawToken !== firstRawToken, 'Resend must generate a new token')
  })

  // TEST 7: Old token is invalidated when resend issues a new token
  await runTest('7. Previous token no longer works after resend', async () => {
    const res = await request('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token: firstRawToken }),
    })
    assert(res.status === 400, 'Old token must be rejected after resend')
  })

  // TEST 8: Valid verification token verifies customer & clears hash
  await runTest('8. Valid verification token marks customer email_verified = true and is single-use', async () => {
    const res = await request('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token: latestRawToken }),
    })
    assert(res.status === 200, `Expected 200, got ${res.status}: ${res.body?.message}`)
    assert(res.body.email_verified === true, 'Expected email_verified = true')

    // Verify /me now reflects email_verified = true
    const meRes = await request('/auth/me', {
      headers: { Authorization: `Bearer ${customerToken}` },
    })
    assert(meRes.status === 200 && meRes.body.user.email_verified === true, 'GET /me should reflect verified')

    // Reusing same token fails (single-use)
    const reuseRes = await request('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token: latestRawToken }),
    })
    assert(reuseRes.status === 400, 'Token must be single-use')
  })

  // TEST 9: Verified customer can now create booking
  await runTest('9. Verified customer succeeds in creating a booking', async () => {
    const res = await request('/bookings', {
      method: 'POST',
      headers: { Authorization: `Bearer ${customerToken}` },
      body: JSON.stringify({
        turf_id: turfId,
        date: getFutureDate(6),
        start_time: '10:00:00',
        end_time: '11:00:00',
      }),
    })
    assert(res.status === 201, `Expected 201, got ${res.status}: ${res.body?.message}`)

    // Clean up this test booking
    await pool.query('UPDATE turf_slots SET booking_id = NULL WHERE booking_id = ?', [
      res.body.booking.id,
    ])
    await pool.query('DELETE FROM bookings WHERE id = ?', [res.body.booking.id])
  })

  // Cleanup
  console.log('\n🧹 Cleaning up email verification test artifacts...')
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

runEmailVerificationTests().catch(async (err) => {
  console.error('Fatal test error:', err)
  if (server) {
    await new Promise((resolve) => server.close(resolve))
  }
  await pool.end()
  process.exit(1)
})
