import express from 'express'
import {
  register,
  login,
  getProfile,
  verifyEmail,
  resendVerificationEmail,
  forgotPassword,
  resetPassword,
} from '../controllers/authController.js'
import {
  authenticateToken,
  authorizeRoles,
  optionalAuthenticate,
} from '../middleware/authMiddleware.js'
import { createRateLimiter } from '../middleware/rateLimitMiddleware.js'

const router = express.Router()

const resendRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 15,
  keyFn: (req) => {
    const emailPart =
      req.user?.email ||
      (typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '')
    return `${req.ip}:${emailPart || 'anon'}`
  },
  message: 'Too many verification email requests. Please wait before trying again.',
})

const verifyRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 30,
  keyFn: (req) => `verify:${req.ip}`,
})

const forgotPasswordRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
  keyFn: (req) => {
    const emailPart =
      typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : ''
    return `forgot:${req.ip}:${emailPart || 'anon'}`
  },
  message: 'Too many password reset requests. Please try again later.',
})

const resetPasswordRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 20,
  keyFn: (req) => `reset:${req.ip}`,
  message: 'Too many password reset attempts. Please try again later.',
})

// Public Routes
router.post('/register', register)
router.post('/login', login)
router.post('/forgot-password', forgotPasswordRateLimiter, forgotPassword)
router.post('/reset-password', resetPasswordRateLimiter, resetPassword)
router.post('/verify-email', verifyRateLimiter, verifyEmail)
router.get('/verify-email', verifyRateLimiter, verifyEmail)
router.post(
  '/resend-verification',
  optionalAuthenticate,
  resendRateLimiter,
  resendVerificationEmail
)

// Protected Routes (Requires valid JWT)
router.get('/me', authenticateToken, getProfile)

// Role-based Verification Route (for verifying RBAC)
router.get('/admin-check', authenticateToken, authorizeRoles('admin'), (req, res) => {
  res.status(200).json({
    status: 'success',
    message: 'Access granted to admin resource.',
    user: {
      id: req.user.id,
      email: req.user.email,
      role: req.user.role,
    },
  })
})

export default router
