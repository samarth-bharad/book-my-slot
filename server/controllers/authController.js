import bcrypt from 'bcryptjs'
import crypto from 'crypto'
import jwt from 'jsonwebtoken'
import pool from '../config/db.js'
import {
  sendVerificationEmail,
  sendPasswordResetEmail,
  isEmailConfigured,
} from '../services/emailService.js'

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/
const INDIAN_PHONE_REGEX = /^(?:\+91[\s-]?|91[\s-]?|0)?([6-9]\d{9})$/
const VERIFICATION_EXPIRY_MINUTES = 30
const RESEND_COOLDOWN_SECONDS = 60
const PASSWORD_RESET_EXPIRY_MINUTES = 30
const PASSWORD_RESET_COOLDOWN_SECONDS = 60

/**
 * Generates a cryptographically secure token, its SHA-256 hash,
 * and expiration timestamp. Only the hash should be stored in DB.
 */
function createOneTimeTokenData(expiryMinutes = VERIFICATION_EXPIRY_MINUTES) {
  const rawToken = crypto.randomBytes(32).toString('hex')
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex')
  const expiresAt = new Date(Date.now() + expiryMinutes * 60 * 1000)
  return { rawToken, tokenHash, expiresAt }
}

function createVerificationTokenData() {
  return createOneTimeTokenData(VERIFICATION_EXPIRY_MINUTES)
}

function hashVerificationToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex')
}

/**
 * Validates password strength for reset password flows.
 * Never returns or logs the password value.
 */
function validatePasswordStrength(password) {
  if (!password || typeof password !== 'string') {
    return 'New password is required.'
  }
  if (password.length < 8) {
    return 'Password must be at least 8 characters long.'
  }
  if (password.length > 72) {
    return 'Password must not exceed 72 characters.'
  }
  if (!/[A-Z]/.test(password)) {
    return 'Password must include at least one uppercase letter (A-Z).'
  }
  if (!/[a-z]/.test(password)) {
    return 'Password must include at least one lowercase letter (a-z).'
  }
  if (!/[0-9]/.test(password)) {
    return 'Password must include at least one number (0-9).'
  }
  if (!/[^A-Za-z0-9\s]/.test(password)) {
    return 'Password must include at least one special character (e.g. @, #, $, !).'
  }
  return null
}

/**
 * Normalizes and validates a 10-digit Indian mobile number.
 * Accepts numbers starting with 6, 7, 8, or 9 with optional +91, 91, or 0 prefix.
 * Returns the 10-digit normalized string, or null if invalid.
 */
function normalizeIndianPhone(phoneInput) {
  if (!phoneInput || typeof phoneInput !== 'string') return null
  const cleaned = phoneInput.trim().replace(/[\s-]/g, '')
  const match = cleaned.match(INDIAN_PHONE_REGEX)
  return match ? match[1] : null
}

/**
 * Generate a signed JWT token
 */
function generateToken(user) {
  const secret = process.env.JWT_SECRET
  if (!secret) {
    throw new Error('JWT_SECRET environment variable is missing.')
  }
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
    },
    secret,
    { expiresIn: '7d' }
  )
}

/**
 * POST /api/auth/register
 * Public registration for customers and turf owners.
 * Note: Admin accounts cannot be created via public registration.
 */
export async function register(req, res) {
  const connection = await pool.getConnection()
  try {
    let { full_name, email, phone, password, role, business_name, business_address } = req.body

    // 1. Sanitize & Normalize Inputs
    full_name = typeof full_name === 'string' ? full_name.trim() : ''
    email = typeof email === 'string' ? email.trim().toLowerCase() : ''
    phone = typeof phone === 'string' ? phone.trim() : null
    password = typeof password === 'string' ? password : ''
    role = typeof role === 'string' ? role.trim().toLowerCase() : 'customer'
    business_name = typeof business_name === 'string' ? business_name.trim() : ''
    business_address = typeof business_address === 'string' ? business_address.trim() : null

    // 2. Validate Required Fields
    if (!full_name || full_name.length < 2 || full_name.length > 100) {
      return res.status(400).json({
        status: 'error',
        field: 'full_name',
        message: 'Full name is required and must be between 2 and 100 characters.',
      })
    }

    if (!email || !EMAIL_REGEX.test(email) || email.length > 150) {
      return res.status(400).json({
        status: 'error',
        field: 'email',
        message: 'A valid email address is required (e.g. user@example.com).',
      })
    }

    let normalizedPhone = null
    if (phone) {
      normalizedPhone = normalizeIndianPhone(phone)
      if (!normalizedPhone) {
        return res.status(400).json({
          status: 'error',
          field: 'phone',
          message: 'Please provide a valid 10-digit Indian mobile number (e.g. 9876543210 or +91 9876543210).',
        })
      }
    }

    if (!password || password.length < 6 || password.length > 72) {
      return res.status(400).json({
        status: 'error',
        field: 'password',
        message: 'Password must be between 6 and 72 characters.',
      })
    }

    // 3. Prevent Privilege Escalation
    if (role === 'admin') {
      return res.status(400).json({
        status: 'error',
        message: 'Admin accounts cannot be created through public registration.',
      })
    }

    if (role !== 'customer' && role !== 'owner') {
      return res.status(400).json({
        status: 'error',
        message: 'Role must be either "customer" or "owner".',
      })
    }

    // 4. Check for Duplicate Email
    const [existingEmail] = await connection.query(
      'SELECT id FROM users WHERE email = ?',
      [email]
    )

    if (existingEmail.length > 0) {
      return res.status(409).json({
        status: 'error',
        field: 'email',
        message: 'An account with this email address already exists.',
      })
    }

    // 5. Check for Duplicate Phone (if provided)
    if (normalizedPhone) {
      const [existingPhone] = await connection.query(
        'SELECT id FROM users WHERE phone = ? OR phone = ? OR phone = ?',
        [normalizedPhone, `+91${normalizedPhone}`, `+91 ${normalizedPhone}`]
      )

      if (existingPhone.length > 0) {
        return res.status(409).json({
          status: 'error',
          field: 'phone',
          message: 'An account with this mobile number already exists.',
        })
      }
    }

    // 6. Hash Password with bcrypt
    const salt = await bcrypt.genSalt(10)
    const password_hash = await bcrypt.hash(password, salt)

    // 7. Execute atomic insertion with transaction
    await connection.beginTransaction()

    let verificationData = null
    if (role === 'customer') {
      verificationData = createVerificationTokenData()
    }

    const [userResult] = await connection.query(
      `INSERT INTO users (
         full_name, email, phone, password_hash, role,
         email_verified, email_verification_token_hash, email_verification_expires_at, last_verification_sent_at
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        full_name,
        email,
        normalizedPhone,
        password_hash,
        role,
        false,
        verificationData ? verificationData.tokenHash : null,
        verificationData ? verificationData.expiresAt : null,
        verificationData ? new Date() : null,
      ]
    )

    const userId = userResult.insertId
    let ownerDetails = null

    // If registering as a turf owner, initialize turf_owners profile
    if (role === 'owner') {
      const turfBusinessName = business_name || `${full_name}'s Sports Arena`
      const [ownerResult] = await connection.query(
        `INSERT INTO turf_owners (user_id, business_name, business_address, approval_status)
         VALUES (?, ?, ?, 'pending')`,
        [userId, turfBusinessName, business_address]
      )

      ownerDetails = {
        id: ownerResult.insertId,
        business_name: turfBusinessName,
        business_address,
        approval_status: 'pending',
      }
    }

    await connection.commit()

    // Send customer verification email after transaction commits
    let emailStatus = { sent: false, configured: isEmailConfigured() }
    if (role === 'customer' && verificationData) {
      emailStatus = await sendVerificationEmail({
        to: email,
        fullName: full_name,
        token: verificationData.rawToken,
      })
    }

    // 8. Generate JWT Token
    const userPayload = {
      id: userId,
      email,
      role,
    }
    const token = generateToken(userPayload)

    // 9. Return Sanitized Response (Never include password, hash, or raw verification token)
    return res.status(201).json({
      status: 'success',
      message:
        role === 'owner'
          ? 'Turf Owner account registered successfully. Verification pending by administrator.'
          : emailStatus.sent
          ? 'Customer account registered successfully. Please check your email to verify your account.'
          : 'Customer account registered successfully. Please verify your email address before booking.',
      verification_email_sent: Boolean(emailStatus.sent),
      email_service_configured: Boolean(emailStatus.configured),
      token,
      user: {
        id: userId,
        full_name,
        email,
        phone: normalizedPhone,
        role,
        is_active: true,
        email_verified: false,
        owner: ownerDetails,
      },
    })
  } catch (error) {
    await connection.rollback()
    console.error('[Registration Error]:', error)
    return res.status(500).json({
      status: 'error',
      message: 'An error occurred during registration. Please try again.',
    })
  } finally {
    connection.release()
  }
}

/**
 * POST /api/auth/login
 * Authenticates user credentials and returns a JWT token.
 */
export async function login(req, res) {
  try {
    let { email, password } = req.body

    email = typeof email === 'string' ? email.trim().toLowerCase() : ''
    password = typeof password === 'string' ? password : ''

    if (!email || !password) {
      return res.status(400).json({
        status: 'error',
        message: 'Both email and password are required.',
      })
    }

    // 1. Query User by Email
    const [users] = await pool.query(
      `SELECT id, full_name, email, phone, password_hash, role, is_active,
              email_verified, email_verified_at, created_at
       FROM users 
       WHERE email = ?`,
      [email]
    )

    // Return generic error for security (prevents user enumeration)
    if (users.length === 0) {
      return res.status(401).json({
        status: 'error',
        message: 'Invalid email or password.',
      })
    }

    const user = users[0]

    // 2. Check if Account is Active
    if (!user.is_active) {
      return res.status(403).json({
        status: 'error',
        message: 'Account is deactivated. Please contact support.',
      })
    }

    // 3. Compare Password Hash
    const isPasswordValid = await bcrypt.compare(password, user.password_hash)
    if (!isPasswordValid) {
      return res.status(401).json({
        status: 'error',
        message: 'Invalid email or password.',
      })
    }

    // 4. Fetch Owner Profile if role is 'owner'
    let ownerDetails = null
    if (user.role === 'owner') {
      const [owners] = await pool.query(
        `SELECT id, business_name, business_address, approval_status, rejection_reason, approved_at
         FROM turf_owners
         WHERE user_id = ?`,
        [user.id]
      )
      if (owners.length > 0) {
        ownerDetails = owners[0]
      }
    }

    // 5. Generate Token
    const token = generateToken(user)

    // 6. Return Sanitized Response
    return res.status(200).json({
      status: 'success',
      message: 'Login successful.',
      token,
      user: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        is_active: Boolean(user.is_active),
        email_verified: Boolean(user.email_verified),
        email_verified_at: user.email_verified_at || null,
        created_at: user.created_at,
        owner: ownerDetails,
      },
    })
  } catch (error) {
    console.error('[Login Error]:', error)
    return res.status(500).json({
      status: 'error',
      message: 'An error occurred during login. Please try again.',
    })
  }
}

/**
 * GET /api/auth/me
 * Retrieves current authenticated user profile using token.
 */
export async function getProfile(req, res) {
  try {
    const user = req.user

    let ownerDetails = null
    if (user.role === 'owner') {
      const [owners] = await pool.query(
        `SELECT id, business_name, business_address, id_proof_type, approval_status, rejection_reason, approved_at
         FROM turf_owners
         WHERE user_id = ?`,
        [user.id]
      )
      if (owners.length > 0) {
        ownerDetails = owners[0]
      }
    }

    return res.status(200).json({
      status: 'success',
      user: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        is_active: Boolean(user.is_active),
        email_verified: Boolean(user.email_verified),
        email_verified_at: user.email_verified_at || null,
        created_at: user.created_at,
        updated_at: user.updated_at,
        owner: ownerDetails,
      },
    })
  } catch (error) {
    console.error('[getProfile Error]:', error)
    return res.status(500).json({
      status: 'error',
      message: 'Failed to retrieve user profile.',
    })
  }
}

/**
 * POST /api/auth/verify-email (and GET /api/auth/verify-email?token=...)
 * Verifies a single-use SHA-256 hashed email verification token.
 */
export async function verifyEmail(req, res) {
  const connection = await pool.getConnection()
  try {
    const rawToken =
      typeof req.body?.token === 'string'
        ? req.body.token.trim()
        : typeof req.query?.token === 'string'
        ? req.query.token.trim()
        : ''

    if (!rawToken || !/^[a-f0-9]{64}$/i.test(rawToken)) {
      return res.status(400).json({
        status: 'error',
        code: 'INVALID_TOKEN',
        message: 'Invalid verification token format.',
      })
    }

    const tokenHash = hashVerificationToken(rawToken)

    await connection.beginTransaction()

    const [rows] = await connection.query(
      `SELECT id, email, full_name, role, email_verified, email_verification_expires_at
       FROM users
       WHERE email_verification_token_hash = ?
       FOR UPDATE`,
      [tokenHash]
    )

    if (rows.length === 0) {
      await connection.rollback()
      return res.status(400).json({
        status: 'error',
        code: 'INVALID_TOKEN',
        message: 'Verification link is invalid or has already been used.',
      })
    }

    const targetUser = rows[0]

    if (targetUser.email_verified) {
      await connection.query(
        `UPDATE users
         SET email_verification_token_hash = NULL,
             email_verification_expires_at = NULL
         WHERE id = ?`,
        [targetUser.id]
      )
      await connection.commit()
      return res.status(200).json({
        status: 'success',
        message: 'Your email address is already verified.',
        email_verified: true,
      })
    }

    if (
      !targetUser.email_verification_expires_at ||
      new Date(targetUser.email_verification_expires_at) <= new Date()
    ) {
      await connection.rollback()
      return res.status(400).json({
        status: 'error',
        code: 'TOKEN_EXPIRED',
        message: 'Verification link has expired. Please request a new verification email.',
      })
    }

    await connection.query(
      `UPDATE users
       SET email_verified = TRUE,
           email_verified_at = NOW(),
           email_verification_token_hash = NULL,
           email_verification_expires_at = NULL
       WHERE id = ?`,
      [targetUser.id]
    )

    await connection.commit()

    return res.status(200).json({
      status: 'success',
      message: 'Email verified successfully! You can now book turf slots.',
      email_verified: true,
    })
  } catch (error) {
    await connection.rollback()
    console.error('[verifyEmail Error]:', error)
    return res.status(500).json({
      status: 'error',
      message: 'Failed to verify email address. Please try again.',
    })
  } finally {
    connection.release()
  }
}

/**
 * POST /api/auth/resend-verification
 * Sends a fresh verification email with per-account cooldown (60s) and rate limiting.
 */
export async function resendVerificationEmail(req, res) {
  try {
    let targetUser = null

    if (req.user) {
      const [rows] = await pool.query(
        `SELECT id, full_name, email, role, is_active, email_verified, last_verification_sent_at
         FROM users
         WHERE id = ?`,
        [req.user.id]
      )
      targetUser = rows[0] || null
    } else {
      const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : ''
      if (!rawEmail || !EMAIL_REGEX.test(rawEmail)) {
        return res.status(400).json({
          status: 'error',
          message: 'Please provide a valid email address.',
        })
      }

      const [rows] = await pool.query(
        `SELECT id, full_name, email, role, is_active, email_verified, last_verification_sent_at
         FROM users
         WHERE email = ?`,
        [rawEmail]
      )
      targetUser = rows[0] || null

      // Prevent user enumeration for unauthenticated requests
      if (!targetUser) {
        return res.status(200).json({
          status: 'success',
          message: 'If an unverified customer account exists for that email, a verification link has been sent.',
          cooldownSeconds: RESEND_COOLDOWN_SECONDS,
        })
      }
    }

    if (!targetUser || !targetUser.is_active) {
      return res.status(404).json({
        status: 'error',
        message: 'Account not found or inactive.',
      })
    }

    if (targetUser.role !== 'customer') {
      return res.status(400).json({
        status: 'error',
        message: 'Email verification via this flow is only applicable for customer accounts.',
      })
    }

    if (targetUser.email_verified) {
      return res.status(200).json({
        status: 'success',
        alreadyVerified: true,
        message: 'Your email address is already verified.',
      })
    }

    // Enforce per-account cooldown
    if (targetUser.last_verification_sent_at) {
      const elapsedSeconds = Math.floor(
        (Date.now() - new Date(targetUser.last_verification_sent_at).getTime()) / 1000
      )
      if (elapsedSeconds < RESEND_COOLDOWN_SECONDS) {
        const retryAfterSeconds = RESEND_COOLDOWN_SECONDS - elapsedSeconds
        return res.status(429).json({
          status: 'error',
          code: 'COOLDOWN_ACTIVE',
          retryAfterSeconds,
          message: `Please wait ${retryAfterSeconds} second(s) before requesting another verification email.`,
        })
      }
    }

    const verificationData = createVerificationTokenData()

    await pool.query(
      `UPDATE users
       SET email_verification_token_hash = ?,
           email_verification_expires_at = ?,
           last_verification_sent_at = NOW()
       WHERE id = ?`,
      [verificationData.tokenHash, verificationData.expiresAt, targetUser.id]
    )

    const emailStatus = await sendVerificationEmail({
      to: targetUser.email,
      fullName: targetUser.full_name,
      token: verificationData.rawToken,
    })

    if (!emailStatus.sent) {
      return res.status(emailStatus.configured ? 502 : 503).json({
        status: 'error',
        verification_email_sent: false,
        email_service_configured: Boolean(emailStatus.configured),
        message: emailStatus.reason || 'Failed to deliver verification email.',
      })
    }

    return res.status(200).json({
      status: 'success',
      verification_email_sent: true,
      email_service_configured: true,
      cooldownSeconds: RESEND_COOLDOWN_SECONDS,
      message: `Verification email sent to ${targetUser.email}. Please check your inbox (expires in ${VERIFICATION_EXPIRY_MINUTES} minutes).`,
    })
  } catch (error) {
    console.error('[resendVerificationEmail Error]:', error)
    return res.status(500).json({
      status: 'error',
      message: 'Failed to resend verification email. Please try again later.',
    })
  }
}

/**
 * POST /api/auth/forgot-password
 * Initiates password reset for an active account without leaking email existence.
 */
export async function forgotPassword(req, res) {
  const genericSuccessMessage =
    'If an active account exists for that email address, a password reset link has been sent.'

  try {
    const email =
      typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : ''

    if (!email || !EMAIL_REGEX.test(email) || email.length > 150) {
      return res.status(400).json({
        status: 'error',
        field: 'email',
        message: 'Please enter a valid email address.',
      })
    }

    const [rows] = await pool.query(
      `SELECT id, full_name, email, role, is_active, last_password_reset_sent_at
       FROM users
       WHERE email = ?`,
      [email]
    )

    if (rows.length === 0 || !rows[0].is_active) {
      return res.status(200).json({
        status: 'success',
        message: genericSuccessMessage,
      })
    }

    const targetUser = rows[0]

    // Respect per-account cooldown silently without disclosing account existence
    if (targetUser.last_password_reset_sent_at) {
      const elapsedSeconds = Math.floor(
        (Date.now() - new Date(targetUser.last_password_reset_sent_at).getTime()) / 1000
      )
      if (elapsedSeconds < PASSWORD_RESET_COOLDOWN_SECONDS) {
        return res.status(200).json({
          status: 'success',
          message: genericSuccessMessage,
        })
      }
    }

    const resetTokenData = createOneTimeTokenData(PASSWORD_RESET_EXPIRY_MINUTES)

    await pool.query(
      `UPDATE users
       SET password_reset_token_hash = ?,
           password_reset_expires_at = ?,
           last_password_reset_sent_at = NOW()
       WHERE id = ?`,
      [resetTokenData.tokenHash, resetTokenData.expiresAt, targetUser.id]
    )

    const emailStatus = await sendPasswordResetEmail({
      to: targetUser.email,
      fullName: targetUser.full_name,
      token: resetTokenData.rawToken,
    })

    if (!emailStatus.sent && !emailStatus.configured) {
      console.error('[forgotPassword] Email service is not configured for password reset delivery.')
    }

    return res.status(200).json({
      status: 'success',
      message: genericSuccessMessage,
    })
  } catch (error) {
    console.error('[forgotPassword Error]:', error)
    return res.status(500).json({
      status: 'error',
      message: 'Failed to process password reset request. Please try again later.',
    })
  }
}

/**
 * POST /api/auth/reset-password
 * Validates single-use SHA-256 reset token, checks password strength,
 * updates password_hash with bcryptjs, and invalidates token inside a transaction.
 */
export async function resetPassword(req, res) {
  const connection = await pool.getConnection()
  try {
    const rawToken = typeof req.body?.token === 'string' ? req.body.token.trim() : ''
    const password = typeof req.body?.password === 'string' ? req.body.password : ''
    const confirmPassword = req.body?.confirmPassword

    if (!rawToken || !/^[a-f0-9]{64}$/i.test(rawToken)) {
      return res.status(400).json({
        status: 'error',
        code: 'INVALID_TOKEN',
        message: 'Invalid password reset token or link.',
      })
    }

    const strengthError = validatePasswordStrength(password)
    if (strengthError) {
      return res.status(400).json({
        status: 'error',
        field: 'password',
        message: strengthError,
      })
    }

    if (confirmPassword !== undefined && password !== confirmPassword) {
      return res.status(400).json({
        status: 'error',
        field: 'confirmPassword',
        message: 'Passwords do not match.',
      })
    }

    const tokenHash = hashVerificationToken(rawToken)

    await connection.beginTransaction()

    const [rows] = await connection.query(
      `SELECT id, email, is_active, password_reset_expires_at
       FROM users
       WHERE password_reset_token_hash = ?
       FOR UPDATE`,
      [tokenHash]
    )

    if (rows.length === 0) {
      await connection.rollback()
      return res.status(400).json({
        status: 'error',
        code: 'INVALID_TOKEN',
        message: 'Password reset link is invalid or has already been used.',
      })
    }

    const targetUser = rows[0]

    if (!targetUser.is_active) {
      await connection.rollback()
      return res.status(403).json({
        status: 'error',
        message: 'Account is deactivated. Please contact support.',
      })
    }

    if (
      !targetUser.password_reset_expires_at ||
      new Date(targetUser.password_reset_expires_at) <= new Date()
    ) {
      await connection.rollback()
      return res.status(400).json({
        status: 'error',
        code: 'TOKEN_EXPIRED',
        message: 'Password reset link has expired. Please request a new reset email.',
      })
    }

    const salt = await bcrypt.genSalt(10)
    const newPasswordHash = await bcrypt.hash(password, salt)

    await connection.query(
      `UPDATE users
       SET password_hash = ?,
           password_reset_token_hash = NULL,
           password_reset_expires_at = NULL
       WHERE id = ?`,
      [newPasswordHash, targetUser.id]
    )

    await connection.commit()

    return res.status(200).json({
      status: 'success',
      message: 'Password has been reset successfully. You can now sign in with your new password.',
    })
  } catch (error) {
    await connection.rollback()
    console.error('[resetPassword Error]:', error)
    return res.status(500).json({
      status: 'error',
      message: 'Failed to reset password. Please try again.',
    })
  } finally {
    connection.release()
  }
}
