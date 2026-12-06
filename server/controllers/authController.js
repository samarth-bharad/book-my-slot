import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import pool from '../config/db.js'

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/
const INDIAN_PHONE_REGEX = /^(?:\+91[\s-]?|91[\s-]?|0)?([6-9]\d{9})$/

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

    const [userResult] = await connection.query(
      `INSERT INTO users (full_name, email, phone, password_hash, role)
       VALUES (?, ?, ?, ?, ?)`,
      [full_name, email, normalizedPhone, password_hash, role]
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

    // 7. Generate JWT Token
    const userPayload = {
      id: userId,
      email,
      role,
    }
    const token = generateToken(userPayload)

    // 8. Return Sanitized Response (Never include password or hash)
    return res.status(201).json({
      status: 'success',
      message:
        role === 'owner'
          ? 'Turf Owner account registered successfully. Verification pending by administrator.'
          : 'Customer account registered successfully.',
      token,
      user: {
        id: userId,
        full_name,
        email,
        phone: normalizedPhone,
        role,
        is_active: true,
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
      `SELECT id, full_name, email, phone, password_hash, role, is_active, created_at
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
