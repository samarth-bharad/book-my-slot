import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import {
  Compass,
  PlusCircle,
  ShieldCheck,
  MapPin,
  Clock,
  CreditCard,
  ArrowRight,
} from 'lucide-react'

export default function Home() {
  const { user, isAuthenticated } = useAuth()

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
          <Link
            to="/turfs"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl text-sm font-semibold bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 shadow-lg shadow-emerald-500/20 transition-all font-sans"
          >
            <Compass className="w-4 h-4" />
            <span>Explore Turfs</span>
          </Link>

          {!isAuthenticated ? (
            <Link
              to="/register?role=owner"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl text-sm font-semibold text-slate-200 bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 hover:border-slate-600 transition-all"
            >
              <PlusCircle className="w-4 h-4 text-emerald-400" />
              <span>List Your Turf</span>
            </Link>
          ) : (
            <Link
              to={
                user?.role === 'admin'
                  ? '/admin'
                  : user?.role === 'owner'
                  ? '/owner/dashboard'
                  : '/my-bookings'
              }
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl text-sm font-semibold text-slate-200 bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 hover:border-slate-600 transition-all"
            >
              <span>
                {user?.role === 'admin'
                  ? 'Admin Dashboard'
                  : user?.role === 'owner'
                  ? 'Owner Dashboard'
                  : 'My Bookings'}
              </span>
              <ArrowRight className="w-4 h-4 text-emerald-400" />
            </Link>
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
    </div>
  )
}
