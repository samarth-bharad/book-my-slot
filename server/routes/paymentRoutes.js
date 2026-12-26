import express from 'express'
import {
  createPaymentOrder,
  verifyPayment,
  handlePaymentFailure,
} from '../controllers/paymentController.js'

import {
  authenticateToken,
  authorizeRoles,
} from '../middleware/authMiddleware.js'

const router = express.Router()

// Create Razorpay order
router.post(
  '/create-order/:bookingId',
  authenticateToken,
  authorizeRoles('customer'),
  createPaymentOrder
)

// Verify Razorpay payment
router.post(
  '/verify',
  authenticateToken,
  authorizeRoles('customer'),
  verifyPayment
)

// Record failed or cancelled payment attempt and release slot hold
router.post(
  '/failure',
  authenticateToken,
  authorizeRoles('customer'),
  handlePaymentFailure
)

export default router