import express from 'express'
import {
  getTurfSlots,
  createBooking,
  getMyBookings,
  getBookingById,
  getOwnerBookings,
  cancelPendingBooking,
} from '../controllers/bookingController.js'
import {
  authenticateToken,
  authorizeRoles,
} from '../middleware/authMiddleware.js'

const router = express.Router()

// 1. Customer's Booking History (Must precede /:id)
router.get('/my-bookings', authenticateToken, authorizeRoles('customer'), getMyBookings)

// 2. Owner's Turf Bookings (Must precede /:id)
router.get('/owner/my-turf-bookings', authenticateToken, authorizeRoles('owner'), getOwnerBookings)

// 3. Query available slots for a turf by turfId and ?date=YYYY-MM-DD
router.get('/turfs/:id/slots', getTurfSlots)

// 4. Create a new slot booking (Protected - Logged in customer only)
router.post('/', authenticateToken, createBooking)

// 5. Cancel unpaid pending booking hold (Protected - Owning customer only)
router.post('/:id/cancel', authenticateToken, authorizeRoles('customer'), cancelPendingBooking)

// 6. Booking details by ID
router.get('/:id', authenticateToken, getBookingById)

export default router
