import crypto from 'crypto'
import pool from '../config/db.js'
import app from '../server.js'
import { setEmailTransportForTesting } from '../services/emailService.js'

let server = null
let BASE_URL = process.env.TEST_API_URL || null

let passedCount = 0
let failedCount = 0
const createdUserIds = []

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

async function runPasswordResetTests() {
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
    return { sent: true, configured: true, messageId: `reset-mock-${sentEmails.length}` }
  })

  console.log('\n======================================================')
  console.log('🔑  Running Forgot Password & Reset Password Test Suite')
  console.log('======================================================\n')

  const uniqueId = Date.now()
  const phoneSuffix = String(uniqueId).slice(-8)
  const customerEmail = `pw_reset_${uniqueId}@example.com`
  const missingEmail = `nonexistent_${uniqueId}@example.com`
  const initialPassword = 'OldPassword@1'
  const updatedPassword = 'NewStrong@2026'

  let userId = null
  let firstResetToken = null
  let secondResetToken = null

  // Setup: Register customer account
  const regRes = await request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      full_name: 'Password Reset Tester',
      email: customerEmail,
      phone: `98${phoneSuffix}`,
      password: initialPassword,
      role: 'customer',
    }),
  })
  assert(regRes.status === 201, `Registration failed: ${regRes.body?.message}`)
  userId = regRes.body.user.id
  createdUserIds.push(userId)

  // Verify the customer's email so we confirm reset-password preserves email_verified
  const verifyEmailMsg = sentEmails.find((e) => e.to === customerEmail && e.type === 'email_verification')
  assert(verifyEmailMsg?.token, 'Expected verification email on registration')
  const verifyRes = await request('/auth/verify-email', {
    method: 'POST',
    body: JSON.stringify({ token: verifyEmailMsg.token }),
  })
  assert(verifyRes.status === 200, 'Customer verification failed')

  // TEST 1: Generic response prevents email enumeration for unregistered emails
  await runTest('1. Forgot password returns generic 200 response for non-existent email without sending email', async () => {
    const beforeCount = sentEmails.length
    const res = await request('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email: missingEmail }),
    })
    assert(res.status === 200, `Expected 200, got ${res.status}`)
    assert(
      res.body.message.includes('If an active account exists'),
      `Unexpected message: ${res.body.message}`
    )
    assert(sentEmails.length === beforeCount, 'No email should be sent for missing account')
  })

  // TEST 2: Registered email triggers reset email with 64-hex token & stores SHA-256 hash
  await runTest('2. Forgot password sends reset link and stores only SHA-256 token hash in DB', async () => {
    const res = await request('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email: customerEmail }),
    })
    assert(res.status === 200, `Expected 200, got ${res.status}`)
    assert(res.body.message.includes('If an active account exists'), 'Expected generic response message')

    const resetEmail = sentEmails.find((e) => e.to === customerEmail && e.type === 'password_reset')
    assert(resetEmail && resetEmail.token, 'Reset password email must be sent')
    assert(resetEmail.resetUrl.includes('/reset-password?token='), 'Email must include reset URL')
    firstResetToken = resetEmail.token
    assert(/^[a-f0-9]{64}$/i.test(firstResetToken), 'Token must be 64-char hex')

    const [rows] = await pool.query(
      'SELECT password_reset_token_hash, password_reset_expires_at FROM users WHERE id = ?',
      [userId]
    )
    const expectedHash = crypto.createHash('sha256').update(firstResetToken).digest('hex')
    assert(rows[0].password_reset_token_hash === expectedHash, 'DB must store SHA-256 hash')
    assert(rows[0].password_reset_token_hash !== firstResetToken, 'DB must never store plaintext token')
    assert(new Date(rows[0].password_reset_expires_at) > new Date(), 'Expiry must be in the future')
  })

  // TEST 3: Invalid / malformed tokens rejected
  await runTest('3. Invalid or malformed reset tokens return 400 INVALID_TOKEN', async () => {
    const malformed = await request('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token: 'bad-token', password: updatedPassword }),
    })
    assert(malformed.status === 400 && malformed.body.code === 'INVALID_TOKEN', 'Expected INVALID_TOKEN')

    const wrongToken = await request('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token: 'b'.repeat(64), password: updatedPassword }),
    })
    assert(wrongToken.status === 400 && wrongToken.body.code === 'INVALID_TOKEN', 'Expected INVALID_TOKEN for unknown hash')
  })

  // TEST 4: Weak password rejected
  await runTest('4. Weak passwords are rejected without consuming token', async () => {
    const res = await request('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token: firstResetToken, password: 'weak' }),
    })
    assert(res.status === 400 && res.body.field === 'password', `Expected 400 password error, got ${res.status}`)

    const [rows] = await pool.query('SELECT password_reset_token_hash FROM users WHERE id = ?', [userId])
    assert(Boolean(rows[0].password_reset_token_hash), 'Token must remain valid after weak password error')
  })

  // TEST 5: Expired reset token rejected with TOKEN_EXPIRED
  await runTest('5. Expired password reset token returns 400 TOKEN_EXPIRED', async () => {
    await pool.query(
      'UPDATE users SET password_reset_expires_at = DATE_SUB(NOW(), INTERVAL 5 MINUTE) WHERE id = ?',
      [userId]
    )

    const res = await request('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token: firstResetToken, password: updatedPassword }),
    })
    assert(res.status === 400, `Expected 400, got ${res.status}`)
    assert(res.body.code === 'TOKEN_EXPIRED', `Expected TOKEN_EXPIRED, got ${res.body.code}`)
  })

  // TEST 6: Fresh reset token succeeds, invalidates token, preserves email_verified
  await runTest('6. Valid token resets password, clears token hash, is single-use, and preserves email_verified', async () => {
    // Move cooldown timestamp back to simulate 60s elapsed
    await pool.query(
      'UPDATE users SET last_password_reset_sent_at = DATE_SUB(NOW(), INTERVAL 2 MINUTE) WHERE id = ?',
      [userId]
    )

    const forgotRes = await request('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email: customerEmail }),
    })
    assert(forgotRes.status === 200, 'Second forgot-password failed')

    const latestEmail = sentEmails[sentEmails.length - 1]
    secondResetToken = latestEmail.token
    assert(secondResetToken && secondResetToken !== firstResetToken, 'New reset token should be issued')

    const resetRes = await request('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({
        token: secondResetToken,
        password: updatedPassword,
        confirmPassword: updatedPassword,
      }),
    })
    assert(resetRes.status === 200, `Expected 200, got ${resetRes.status}: ${resetRes.body?.message}`)

    // Confirm token columns cleared & email_verified preserved
    const [rows] = await pool.query(
      'SELECT email_verified, password_reset_token_hash, password_reset_expires_at FROM users WHERE id = ?',
      [userId]
    )
    assert(rows[0].email_verified === 1, 'email_verified must remain preserved')
    assert(rows[0].password_reset_token_hash === null, 'Token hash must be cleared after reset')
    assert(rows[0].password_reset_expires_at === null, 'Token expiry must be cleared after reset')

    // Single-use enforcement: reusing token fails
    const reuseRes = await request('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token: secondResetToken, password: 'AnotherStrong@99' }),
    })
    assert(reuseRes.status === 400 && reuseRes.body.code === 'INVALID_TOKEN', 'Token reuse must fail')
  })

  // TEST 7: Old password fails; new password logs in cleanly with valid JWT
  await runTest('7. Old password fails login (401) and new password logs in successfully (200)', async () => {
    const oldLogin = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: customerEmail, password: initialPassword }),
    })
    assert(oldLogin.status === 401, `Expected 401 for old password, got ${oldLogin.status}`)

    const newLogin = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: customerEmail, password: updatedPassword }),
    })
    assert(newLogin.status === 200, `Expected 200 for new password, got ${newLogin.status}`)
    assert(Boolean(newLogin.body.token), 'Expected JWT token on login')
    assert(newLogin.body.user.email_verified === true, 'Verified flag preserved on login')

    const meRes = await request('/auth/me', {
      headers: { Authorization: `Bearer ${newLogin.body.token}` },
    })
    assert(meRes.status === 200 && meRes.body.user.email === customerEmail, 'GET /me failed with new login token')
  })

  // TEST 8: Rate limiter on /forgot-password
  await runTest('8. Rate limiting blocks excessive /forgot-password attempts (429)', async () => {
    const rateEmail = `rate_${uniqueId}@example.com`
    let hit429 = false
    for (let i = 0; i < 12; i++) {
      const r = await request('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: rateEmail }),
      })
      if (r.status === 429) {
        hit429 = true
        break
      }
    }
    assert(hit429, 'Expected HTTP 429 rate limit response after repeated requests')
  })

  // Cleanup
  console.log('\n🧹 Cleaning up password reset test artifacts...')
  if (createdUserIds.length > 0) {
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

runPasswordResetTests().catch(async (err) => {
  console.error('Fatal test error:', err)
  if (server) {
    await new Promise((resolve) => server.close(resolve))
  }
  await pool.end()
  process.exit(1)
})
