import express from 'express'
import {
  createPaymentOrder,
  verifyPayment,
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

export default router