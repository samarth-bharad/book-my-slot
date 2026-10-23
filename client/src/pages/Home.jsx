import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import {
  Compass,
  PlusCircle,
  ShieldCheck,
  MapPin,
  Clock,
  CreditCard,
  Activity,
  Server,
  Database,
  Layers,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react'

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
    <div className="space-y-12 sm:space-y-16">
      {/* Personalized Member Welcome Bar (when authenticated) */}
      {isAuthenticated && (
        <section className="bg-slate-900/60 border border-slate-800 rounded-2xl p-5 sm:p-6 backdrop-blur">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                  Logged In • {user.role}
                </span>
                {user.role === 'owner' && user.owner?.approval_status === 'pending' && (
                  <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/25">
                    Owner Approval Pending
                  </span>
                )}
              </div>
              <h2 className="text-xl font-bold text-white">
                Welcome back, {user.full_name}
              </h2>
              <p className="text-xs text-slate-400">
                {user.email} {user.phone && `• ${user.phone}`}
              </p>
            </div>

            <div className="flex items-center gap-2 text-xs">
              {user.role === 'owner' ? (
                <div className="px-3.5 py-2 rounded-xl bg-teal-500/10 text-teal-300 border border-teal-500/20 font-medium">
                  {user.owner?.business_name || 'Turf Owner Dashboard'}
                </div>
              ) : (
                <div className="px-3.5 py-2 rounded-xl bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 font-medium">
                  Customer Account Active
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Hero Section */}
      <section className="text-center max-w-3xl mx-auto space-y-6 pt-4 sm:pt-8">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-medium bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
          <span>PlayMapJS Sports Turf Booking Platform</span>
        </div>

        <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-white leading-[1.15]">
          Book Your Pitch. <br />
          <span className="text-emerald-400">Play Without Delays.</span>
        </h1>

        <p className="text-base sm:text-lg text-slate-400 max-w-2xl mx-auto leading-relaxed">
          Discover verified football, cricket, and badminton turfs. Check real-time slot availability, 
          view pitches on OpenStreetMap, and lock reservations instantly with zero double-bookings.
        </p>

        {/* Primary Call-to-Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 pt-2">
          <a
            href="#system-status"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl text-sm font-semibold bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 shadow-lg shadow-emerald-500/20 transition-all font-sans"
          >
            <Compass className="w-4 h-4" />
            <span>Explore Turfs</span>
          </a>

          {!isAuthenticated ? (
            <Link
              to="/register?role=owner"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl text-sm font-semibold text-slate-200 bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 hover:border-slate-600 transition-all"
            >
              <PlusCircle className="w-4 h-4 text-emerald-400" />
              <span>List Your Turf</span>
            </Link>
          ) : (
            <a
              href="#system-status"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl text-sm font-semibold text-slate-200 bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 transition-all"
            >
              <span>Platform Health</span>
              <ArrowRight className="w-4 h-4 text-slate-400" />
            </a>
          )}
        </div>
      </section>

      {/* Value Proposition Highlights */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900/50 border border-slate-800/80 rounded-2xl p-5 space-y-2 hover:border-slate-700 transition-colors">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center mb-3">
            <MapPin className="w-4 h-4" />
          </div>
          <h2 className="text-sm font-bold text-white">PlayMapJS Maps</h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            Interactive OpenStreetMap integration to find nearest turfs and get directions with zero billing keys.
          </p>
        </div>

        <div className="bg-slate-900/50 border border-slate-800/80 rounded-2xl p-5 space-y-2 hover:border-slate-700 transition-colors">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center mb-3">
            <Clock className="w-4 h-4" />
          </div>
          <h2 className="text-sm font-bold text-white">Real-Time Slots</h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            Atomic concurrency locking prevents simultaneous claims and eliminates duplicate reservations.
          </p>
        </div>

        <div className="bg-slate-900/50 border border-slate-800/80 rounded-2xl p-5 space-y-2 hover:border-slate-700 transition-colors">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center mb-3">
            <CreditCard className="w-4 h-4" />
          </div>
          <h2 className="text-sm font-bold text-white">Instant Payment</h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            Razorpay sandbox checkout with server-side HMAC SHA-256 cryptographic verification.
          </p>
        </div>

        <div className="bg-slate-900/50 border border-slate-800/80 rounded-2xl p-5 space-y-2 hover:border-slate-700 transition-colors">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center mb-3">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <h2 className="text-sm font-bold text-white">Owner Verification</h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            Admin oversight ensures all listed sports facilities meet quality, pricing, and timing standards.
          </p>
        </div>
      </section>

      {/* Backend Health Check & System Status Section (Preserved Functionality) */}
      <section id="system-status" className="bg-slate-900/70 border border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-5 border-b border-slate-800">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-400" />
              <h2 className="text-base font-bold text-white">System Diagnostics &amp; Health</h2>
              <span className="text-[10px] font-mono text-slate-400 bg-slate-800 px-2 py-0.5 rounded border border-slate-700/60">
                /api/health
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Live heartbeat monitoring Express API runtime and MySQL connection pool.
            </p>
          </div>

          <button
            onClick={checkHealth}
            disabled={healthStatus.loading}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 transition-all disabled:opacity-50 cursor-pointer shadow-sm shadow-emerald-500/15"
          >
            {healthStatus.loading ? 'Checking...' : 'Refresh Status'}
          </button>
        </div>

        <div>
          {healthStatus.loading ? (
            <div className="flex items-center gap-3 text-slate-400 text-xs py-3">
              <div className="w-4 h-4 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin"></div>
              <span>Connecting to backend API...</span>
            </div>
          ) : healthStatus.connected ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>Express Server Online &amp; MySQL Connected</span>
              </div>
              <div className="bg-[#05080f] rounded-xl p-4 font-mono text-xs text-slate-300 border border-slate-800/80 overflow-x-auto">
                <pre>{JSON.stringify(healthStatus.data, null, 2)}</pre>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-amber-400 text-xs font-semibold">
                <span className="w-2 h-2 rounded-full bg-amber-400"></span>
                <span>Backend Not Reachable</span>
              </div>
              <p className="text-xs text-slate-400">
                Ensure the server is running on port 5000 (`npm run dev` in `server`). Error: {healthStatus.error}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Architecture Highlights */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-slate-900/40 border border-slate-800/80 rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-wider">
            <Layers className="w-3.5 h-3.5" />
            <span>Frontend Client</span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            React 19 &amp; Vite with Tailwind CSS, client-side routing, and responsive mobile-first navigation.
          </p>
        </div>

        <div className="bg-slate-900/40 border border-slate-800/80 rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-wider">
            <Server className="w-3.5 h-3.5" />
            <span>REST API Server</span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Node.js &amp; Express ES modules with JWT authentication, bcrypt hashing, and role verification.
          </p>
        </div>

        <div className="bg-slate-900/40 border border-slate-800/80 rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-cyan-400 text-xs font-bold uppercase tracking-wider">
            <Database className="w-3.5 h-3.5" />
            <span>MySQL Database</span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            InnoDB relational schema with foreign key constraints, composite unique indexes, and migrations.
          </p>
        </div>
      </section>
    </div>
  )
}
