import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import path from 'path'
import { fileURLToPath } from 'url'
import { checkDbStatus } from './config/db.js'
import authRoutes from './routes/authRoutes.js'
import turfRoutes from './routes/turfRoutes.js'
import adminRoutes from './routes/adminRoutes.js'
import bookingRoutes from './routes/bookingRoutes.js'
import paymentRoutes from './routes/paymentRoutes.js'
import { handleRazorpayWebhook } from './controllers/paymentController.js'

dotenv.config()

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const app = express()
const PORT = process.env.PORT || 5000
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173'

// Enable Cross-Origin Resource Sharing
app.use(
  cors({
    origin: [CLIENT_URL, 'http://localhost:5173', 'http://127.0.0.1:5173'],
    credentials: true,
  })
)

// Razorpay Webhook MUST receive untouched raw JSON buffer before express.json()
app.post(
  '/api/payments/webhook',
  express.raw({ type: 'application/json' }),
  handleRazorpayWebhook
)

// Body parsing middleware
app.use(express.json())
app.use(express.urlencoded({ extended: true }))

// Static file serving for uploads
app.use('/uploads', express.static(path.join(__dirname, 'uploads')))

// Root information endpoint
app.get('/', (req, res) => {
  res.json({
    project: 'Book My Slot – PlayMapJS API',
    version: '1.0.0',
    phase: 'Phase 3: Turf Listing System',
    endpoints: {
      health: '/api/health',
      auth: {
        register: 'POST /api/auth/register',
        login: 'POST /api/auth/login',
        profile: 'GET /api/auth/me',
      },
      turfs: {
        list: 'GET /api/turfs',
        details: 'GET /api/turfs/:id',
        create: 'POST /api/turfs (Owner)',
        update: 'PUT /api/turfs/:id (Owner/Admin)',
        myTurfs: 'GET /api/turfs/owner/my-turfs (Owner)',
      },
      admin: {
        stats: 'GET /api/admin/stats (Admin)',
        owners: 'GET /api/admin/owners (Admin)',
        ownerStatus: 'PATCH /api/admin/owners/:id/status (Admin)',
        turfs: 'GET /api/admin/turfs (Admin)',
        turfStatus: 'PATCH /api/admin/turfs/:id/status (Admin)',
      },
    },
  })
})

// Authentication Routes
app.use('/api/auth', authRoutes)

// Turf Listing Routes
app.use('/api/turfs', turfRoutes)

// Admin Dashboard & Moderation Routes
app.use('/api/admin', adminRoutes)

// Customer Booking Routes
app.use('/api/bookings', bookingRoutes)

app.use('/api/payments', paymentRoutes)



// Server Health Check endpoint
// Does not require database connection to pass
app.get('/api/health', async (req, res) => {
  const dbHealth = await checkDbStatus()

  res.status(200).json({
    status: 'ok',
    service: 'Book My Slot API',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
    database: dbHealth,
  })
})

// 404 Handler
app.use((req, res) => {
  res.status(404).json({
    status: 'error',
    message: `Endpoint ${req.method} ${req.originalUrl} not found.`,
  })
})

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('[Server Error]:', err)
  res.status(500).json({
    status: 'error',
    message: 'Internal server error occurred.',
    error: process.env.NODE_ENV === 'development' ? err.message : undefined,
  })
})

// Start server only when executed directly (allows test suites to import app without port conflicts)
const isMainModule = process.argv[1] && path.resolve(process.argv[1]) === __filename
if (isMainModule) {
  app.listen(PORT, () => {
    console.log(`\n======================================================`)
    console.log(`⚽ Book My Slot – PlayMapJS Backend Server`)
    console.log(`======================================================`)
    console.log(`🚀 Server running on: http://localhost:${PORT}`)
    console.log(`🩺 Health check URL:  http://localhost:${PORT}/api/health`)
    console.log(`🌐 Allowed Client:    ${CLIENT_URL}`)
    console.log(`======================================================\n`)
  })
}

export default app
