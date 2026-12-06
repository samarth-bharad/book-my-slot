import express from 'express'
import {
  getDashboardStats,
  getOwnerApplications,
  updateOwnerStatus,
  getTurfApplications,
  updateTurfStatus,
} from '../controllers/adminController.js'
import { authenticateToken, authorizeRoles } from '../middleware/authMiddleware.js'

const router = express.Router()

// Enforce strict Admin authentication & role verification across ALL routes
router.use(authenticateToken, authorizeRoles('admin'))

// 1. Dashboard Statistics
router.get('/stats', getDashboardStats)

// 2. Turf Owner Application Management
router.get('/owners', getOwnerApplications)
router.patch('/owners/:id/status', updateOwnerStatus)
router.post('/owners/:id/approve', (req, res) => {
  req.body.status = 'approved'
  return updateOwnerStatus(req, res)
})
router.post('/owners/:id/reject', (req, res) => {
  req.body.status = 'rejected'
  return updateOwnerStatus(req, res)
})

// 3. Turf Listings Approval Management
router.get('/turfs', getTurfApplications)
router.patch('/turfs/:id/status', updateTurfStatus)
router.post('/turfs/:id/approve', (req, res) => {
  req.body.status = 'approved'
  return updateTurfStatus(req, res)
})
router.post('/turfs/:id/reject', (req, res) => {
  req.body.status = 'rejected'
  return updateTurfStatus(req, res)
})

export default router
