import express from 'express'
import { register, login, getProfile } from '../controllers/authController.js'
import { authenticateToken, authorizeRoles } from '../middleware/authMiddleware.js'

const router = express.Router()

// Public Routes
router.post('/register', register)
router.post('/login', login)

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
