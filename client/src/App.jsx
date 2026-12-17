import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import Navbar from './components/Navbar'
import Home from './pages/Home'
import Login from './pages/Login'
import Register from './pages/Register'
import TurfList from './pages/TurfList'
import TurfDetails from './pages/TurfDetails'
import ProtectedRoute from './components/ProtectedRoute'
import AdminDashboard from './pages/admin/AdminDashboard'
import AdminOwners from './pages/admin/AdminOwners'
import AdminTurfs from './pages/admin/AdminTurfs'
import OwnerDashboard from './pages/owner/OwnerDashboard'
import OwnerTurfs from './pages/owner/OwnerTurfs'
import CreateTurf from './pages/owner/CreateTurf'
import EditTurf from './pages/owner/EditTurf'
import OwnerBookings from './pages/owner/OwnerBookings'
import MyBookings from './pages/MyBookings'
import VerifyEmail from './pages/VerifyEmail'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import EmailVerificationBanner from './components/EmailVerificationBanner'

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <div className="min-h-screen bg-[#080c14] text-slate-100 flex flex-col justify-between font-sans selection:bg-emerald-500 selection:text-slate-950 relative overflow-x-hidden">
          {/* Subtle ambient background glow */}
          <div className="pointer-events-none fixed inset-0 overflow-hidden">
            <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[650px] h-[350px] bg-emerald-500/5 blur-[120px] rounded-full"></div>
            <div className="absolute top-[600px] -right-40 w-[450px] h-[350px] bg-teal-500/5 blur-[140px] rounded-full"></div>
          </div>

          {/* Navigation Bar */}
          <Navbar />

          {/* Unverified Email Notice for Customers */}
          <EmailVerificationBanner />

          {/* Main Content */}
          <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 relative z-10">
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/verify-email" element={<VerifyEmail />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/turfs" element={<TurfList />} />
              <Route path="/turfs/:id" element={<TurfDetails />} />

              {/* Protected Administrator Routes */}
              <Route
                path="/admin"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <AdminDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/owners"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <AdminOwners />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/turfs"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <AdminTurfs />
                  </ProtectedRoute>
                }
              />

              {/* Protected Customer Routes */}
              <Route
                path="/my-bookings"
                element={
                  <ProtectedRoute allowedRoles={['customer']}>
                    <MyBookings />
                  </ProtectedRoute>
                }
              />

              {/* Protected Turf Owner Routes */}
              <Route
                path="/owner/dashboard"
                element={
                  <ProtectedRoute allowedRoles={['owner']}>
                    <OwnerDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/owner/turfs"
                element={
                  <ProtectedRoute allowedRoles={['owner']}>
                    <OwnerTurfs />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/owner/turfs/create"
                element={
                  <ProtectedRoute allowedRoles={['owner']}>
                    <CreateTurf />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/owner/turfs/:id/edit"
                element={
                  <ProtectedRoute allowedRoles={['owner', 'admin']}>
                    <EditTurf />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/owner/bookings"
                element={
                  <ProtectedRoute allowedRoles={['owner']}>
                    <OwnerBookings />
                  </ProtectedRoute>
                }
              />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>

          {/* Footer */}
          <footer className="w-full bg-[#06090f] border-t border-slate-800/80 py-6 relative z-10 text-xs text-slate-400">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
              <span>Copyright © 2026 Samarth Bharad</span>
              <div className="flex flex-col sm:flex-row items-center gap-3 sm:gap-6">
                <span>
                  GitHub:{' '}
                  <a
                    href="https://github.com/samarth-bharad"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-emerald-400 hover:text-emerald-300 underline underline-offset-2 transition-colors"
                  >
                    https://github.com/samarth-bharad
                  </a>
                </span>
                <span>
                  Email:{' '}
                  <a
                    href="mailto:samarthbharad06@gmail.com"
                    className="text-emerald-400 hover:text-emerald-300 underline underline-offset-2 transition-colors"
                  >
                    samarthbharad06@gmail.com
                  </a>
                </span>
              </div>
            </div>
          </footer>
        </div>
      </AuthProvider>
    </BrowserRouter>
  )
}
