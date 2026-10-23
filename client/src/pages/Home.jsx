import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { User, Shield, Building, LogIn, UserPlus } from 'lucide-react'

export default function Home() {
  const { user, isAuthenticated } = useAuth()
  const [healthStatus, setHealthStatus] = useState({
    loading: true,
    connected: false,
    data: null,
    error: null,
  })

  const checkHealth = async () => {
    setHealthStatus((prev) => ({ ...prev, loading: true, error: null }))
    try {
      const response = await fetch('/api/health')
      if (!response.ok) {
        throw new Error(`Server returned HTTP ${response.status}`)
      }
      const data = await response.json()
      setHealthStatus({
        loading: false,
        connected: true,
        data,
        error: null,
      })
    } catch (err) {
      setHealthStatus({
        loading: false,
        connected: false,
        data: null,
        error: err.message,
      })
    }
  }

  useEffect(() => {
    checkHealth()
  }, [])

  return (
    <div className="space-y-10">
      {/* Personalized Welcome Banner (for logged in users) */}
      {isAuthenticated && (
        <section className="bg-gradient-to-r from-emerald-950/40 via-slate-900/60 to-teal-950/40 border border-emerald-500/20 rounded-2xl p-6 sm:p-8 backdrop-blur shadow-xl">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Logged in as {user.role?.toUpperCase()}
                </span>
                {user.role === 'owner' && user.owner?.approval_status === 'pending' && (
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    Verification Pending
                  </span>
                )}
              </div>
              <h2 className="text-2xl font-bold text-white">
                Welcome, {user.full_name}!
              </h2>
              <p className="text-sm text-slate-400">
                Email: <span className="text-slate-300 font-mono">{user.email}</span>
                {user.phone && <span> • Phone: {user.phone}</span>}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {user.role === 'customer' && (
                <div className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Ready to book slots in Phase 4
                </div>
              )}
              {user.role === 'owner' && (
                <div className="px-4 py-2 rounded-xl text-xs font-semibold bg-teal-500/20 text-teal-300 border border-teal-500/30">
                  {user.owner?.business_name || 'Turf Owner Portal'}
                </div>
              )}
              {user.role === 'admin' && (
                <div className="px-4 py-2 rounded-xl text-xs font-semibold bg-purple-500/20 text-purple-300 border border-purple-500/30">
                  Administrator Session
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Hero Content */}
      <section className="text-center space-y-4">
        <div className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold bg-slate-900 border border-slate-800 text-slate-300">
          ⚽ Diploma Final-Year Project Rebuild
        </div>
        <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight text-white leading-tight">
          Sports Turf Booking Engine <br className="hidden md:inline" />
          <span className="bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400 bg-clip-text text-transparent">
            powered by PlayMapJS
          </span>
        </h1>
        <p className="text-slate-400 max-w-2xl mx-auto text-base md:text-lg">
          Full-stack turf reservations with OpenStreetMap integration, real-time slot locking, 
          Razorpay payment gateway, and automated email confirmations.
        </p>

        {/* Quick CTA Buttons (when unauthenticated) */}
        {!isAuthenticated && (
          <div className="flex items-center justify-center gap-3 pt-2">
            <Link
              to="/login"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-slate-200 bg-slate-900 hover:bg-slate-800 border border-slate-800 transition-all"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign In</span>
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-500/20 transition-all font-sans"
            >
              <UserPlus className="w-4 h-4" />
              <span>Register Account</span>
            </Link>
          </div>
        )}
      </section>

      {/* Backend Connectivity Status Card */}
      <section className="bg-slate-900/80 backdrop-blur border border-slate-800 rounded-2xl p-6 md:p-8 shadow-2xl">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-6 border-b border-slate-800/80">
          <div>
            <h3 className="text-lg font-semibold text-white flex items-center gap-2">
              <span>Backend API Health Check</span>
              <span className="text-xs font-mono text-slate-400 bg-slate-800 px-2 py-0.5 rounded">
                /api/health
              </span>
            </h3>
            <p className="text-sm text-slate-400 mt-1">
              Monitors Express.js server status and MySQL connection pool readiness.
            </p>
          </div>
          <button
            onClick={checkHealth}
            disabled={healthStatus.loading}
            className="px-4 py-2 rounded-xl text-sm font-semibold bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 transition-all disabled:opacity-50 cursor-pointer shadow-lg shadow-emerald-500/20 font-sans"
          >
            {healthStatus.loading ? 'Checking...' : 'Refresh Status'}
          </button>
        </div>

        <div className="mt-6">
          {healthStatus.loading ? (
            <div className="flex items-center gap-3 text-slate-400 text-sm py-4">
              <div className="w-4 h-4 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin"></div>
              Connecting to backend API...
            </div>
          ) : healthStatus.connected ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2.5 text-emerald-400 font-medium text-sm">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-sm shadow-emerald-400"></span>
                <span>Server Online &amp; Healthy</span>
              </div>
              <div className="bg-slate-950 rounded-xl p-4 font-mono text-xs text-slate-300 border border-slate-800/60 overflow-x-auto">
                <pre>{JSON.stringify(healthStatus.data, null, 2)}</pre>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-2.5 text-amber-400 font-medium text-sm">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400"></span>
                <span>Backend Not Reachable</span>
              </div>
              <p className="text-xs text-slate-400">
                Ensure the Express backend is running on port 5000 (`npm run dev` in the `server` folder). Error: {healthStatus.error}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Phase Architecture Checklist */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-slate-900/50 border border-slate-800/80 rounded-xl p-5 space-y-2">
          <div className="text-emerald-400 text-sm font-bold flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
            Authentication Active
          </div>
          <p className="text-xs text-slate-400">
            JWT session management, bcrypt hashing, customer &amp; owner role-based registration.
          </p>
        </div>
        <div className="bg-slate-900/50 border border-slate-800/80 rounded-xl p-5 space-y-2">
          <div className="text-emerald-400 text-sm font-bold flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
            Server (Express + ES Modules)
          </div>
          <p className="text-xs text-slate-400">
            REST server with modular structure, CORS, JSON parsers, and safe health-check endpoint.
          </p>
        </div>
        <div className="bg-slate-900/50 border border-slate-800/80 rounded-xl p-5 space-y-2">
          <div className="text-cyan-400 text-sm font-bold flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-cyan-400"></span>
            Database (MySQL2 Pool)
          </div>
          <p className="text-xs text-slate-400">
            InnoDB tables created for users, owners, turfs, slots, bookings, and payments.
          </p>
        </div>
      </section>
    </div>
  )
}
