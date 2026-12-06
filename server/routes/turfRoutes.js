import express from 'express'
import {
  getAllTurfs,
  getTurfById,
  createTurf,
  updateTurf,
  getMyTurfs,
  getOwnerDashboard,
  toggleTurfActive,
  uploadTurfImages,
} from '../controllers/turfController.js'
import { getTurfSlots } from '../controllers/bookingController.js'
import {
  authenticateToken,
  authorizeRoles,
  optionalAuthenticate,
} from '../middleware/authMiddleware.js'
import {
  uploadTurfImagesMiddleware,
  handleUploadErrors,
} from '../middleware/uploadMiddleware.js'

const router = express.Router()

// 1. Owner Dashboard Stats (Must precede /:id to avoid collision)
router.get('/owner/dashboard', authenticateToken, authorizeRoles('owner'), getOwnerDashboard)

// 2. Owner's Turfs List (Must precede /:id to avoid collision)
router.get('/owner/my-turfs', authenticateToken, authorizeRoles('owner'), getMyTurfs)

// 3. Upload Turf Images (Protected - Owner or Admin)
router.post(
  '/upload-images',
  authenticateToken,
  authorizeRoles('owner', 'admin'),
  handleUploadErrors(uploadTurfImagesMiddleware.array('images', 10)),
  uploadTurfImages
)

// 4. Public Turf List with Filters (?city=&sport=&minPrice=&maxPrice=&search=)
router.get('/', getAllTurfs)

// 5. Query Available Slots for a Turf
router.get('/:id/slots', getTurfSlots)

// 6. Turf Details by ID (Public for approved; owner/admin can view their own pending/inactive turf)
router.get('/:id', optionalAuthenticate, getTurfById)

// 7. Create Turf (Protected - Turf Owner only)
router.post('/', authenticateToken, authorizeRoles('owner'), createTurf)

// 8. Update Turf (Protected - Turf Owner or Admin)
router.put('/:id', authenticateToken, authorizeRoles('owner', 'admin'), updateTurf)

// 9. Toggle Turf Active/Inactive (Protected - Turf Owner or Admin)
router.patch('/:id/toggle-active', authenticateToken, authorizeRoles('owner', 'admin'), toggleTurfActive)

export default router
