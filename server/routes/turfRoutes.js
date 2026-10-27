import express from 'express'
import {
  getAllTurfs,
  getTurfById,
  createTurf,
  updateTurf,
  getMyTurfs,
} from '../controllers/turfController.js'
import {
  authenticateToken,
  authorizeRoles,
  optionalAuthenticate,
} from '../middleware/authMiddleware.js'

const router = express.Router()

// 1. Owner's Turfs List (Must precede /:id to avoid route collision)
router.get('/owner/my-turfs', authenticateToken, authorizeRoles('owner'), getMyTurfs)

// 2. Public Turf List with Filters (?city=&sport=&minPrice=&maxPrice=&search=)
router.get('/', getAllTurfs)

// 3. Turf Details by ID (Public for approved; owner/admin can view their own pending turf)
router.get('/:id', optionalAuthenticate, getTurfById)

// 4. Create Turf (Protected - Turf Owner only)
router.post('/', authenticateToken, authorizeRoles('owner'), createTurf)

// 5. Update Turf (Protected - Turf Owner or Admin)
router.put('/:id', authenticateToken, authorizeRoles('owner', 'admin'), updateTurf)

export default router
