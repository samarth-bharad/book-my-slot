import jwt from 'jsonwebtoken'
import pool from '../config/db.js'

/**
 * Middleware: Verifies JSON Web Token from Authorization header.
 * Attaches authenticated user data (excluding sensitive fields) to req.user.
 */
export async function authenticateToken(req, res, next) {
  try {
    const authHeader = req.headers['authorization'] || req.headers['Authorization']
    if (!authHeader) {
      return res.status(401).json({
        status: 'error',
        message: 'Access denied. No authentication token provided.',
      })
    }

    // Expected format: "Bearer <token>"
    const parts = authHeader.split(' ')
    if (parts.length !== 2 || parts[0] !== 'Bearer') {
      return res.status(401).json({
        status: 'error',
        message: 'Invalid authorization format. Format must be "Bearer <token>".',
      })
    }

    const token = parts[1]
    if (!token || token === 'null' || token === 'undefined') {
      return res.status(401).json({
        status: 'error',
        message: 'Invalid authentication token.',
      })
    }

    const secret = process.env.JWT_SECRET

    if (!secret) {
      console.error('[Auth Error]: JWT_SECRET is not configured on the server.')
      return res.status(500).json({
        status: 'error',
        message: 'Internal server configuration error.',
      })
    }

    // Verify token
    let decoded
    try {
      decoded = jwt.verify(token, secret)
    } catch (jwtErr) {
      if (jwtErr.name === 'TokenExpiredError') {
        return res.status(401).json({
          status: 'error',
          message: 'Token has expired. Please log in again.',
        })
      }
      return res.status(401).json({
        status: 'error',
        message: 'Invalid authentication token.',
      })
    }

    if (!decoded || !decoded.id) {
      return res.status(401).json({
        status: 'error',
        message: 'Invalid authentication token.',
      })
    }

    // Verify user exists and is active in database
    const [rows] = await pool.query(
      `SELECT id, full_name, email, phone, role, is_active,
              email_verified, email_verified_at, created_at, updated_at 
       FROM users 
       WHERE id = ?`,
      [decoded.id]
    )

    if (rows.length === 0) {
      return res.status(401).json({
        status: 'error',
        message: 'User account no longer exists.',
      })
    }

    const user = rows[0]

    if (!user.is_active) {
      return res.status(403).json({
        status: 'error',
        message: 'Account is deactivated. Please contact support.',
      })
    }

    // Attach sanitized user object
    req.user = user
    next()
  } catch (error) {
    console.error('[authenticateToken error]:', error)
    return res.status(500).json({
      status: 'error',
      message: 'Failed to authenticate user.',
    })
  }
}

/**
 * Middleware factory: Restricts endpoint access to specific roles.
 * Example: authorizeRoles('admin') or authorizeRoles('owner', 'admin')
 */
export function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        status: 'error',
        message: 'Unauthorized. Authentication required.',
      })
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        status: 'error',
        message: `Forbidden. Requires one of the following roles: [${allowedRoles.join(', ')}].`,
      })
    }

    next()
  }
}

/**
 * Middleware: Optional authentication.
 * If a valid JWT is present, populates req.user. If not, proceeds without error.
 */
export async function optionalAuthenticate(req, res, next) {
  try {
    const authHeader = req.headers['authorization'] || req.headers['Authorization']
    if (!authHeader) {
      req.user = null
      return next()
    }

    const parts = authHeader.split(' ')
    if (parts.length !== 2 || parts[0] !== 'Bearer') {
      req.user = null
      return next()
    }

    const token = parts[1]
    const secret = process.env.JWT_SECRET

    if (!secret) {
      req.user = null
      return next()
    }

    let decoded
    try {
      decoded = jwt.verify(token, secret)
    } catch {
      req.user = null
      return next()
    }

    const [rows] = await pool.query(
      `SELECT id, full_name, email, phone, role, is_active, email_verified, email_verified_at 
       FROM users 
       WHERE id = ?`,
      [decoded.id]
    )

    if (rows.length > 0 && rows[0].is_active) {
      req.user = rows[0]
    } else {
      req.user = null
    }

    next()
  } catch {
    req.user = null
    next()
  }
}

