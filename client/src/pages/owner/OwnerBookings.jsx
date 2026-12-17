import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import OwnerNav from '../../components/OwnerNav'
import {
  Calendar,
  Clock,
  User,
  Phone,
  Mail,
  Trophy,
  RefreshCw,
  AlertCircle,
  Tag,
  CheckCircle2,
  Hourglass,
  XCircle,
  Building,
  DollarSign,
} from 'lucide-react'

export default function OwnerBookings() {
  const { token, user } = useAuth()
  const [bookings, setBookings] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [filter, setFilter] = useState('all')

  const fetchOwnerBookings = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/bookings/owner/my-turf-bookings', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      if (!res.ok) {
        throw new Error(`Failed to load venue bookings (HTTP ${res.status})`)
      }

      const json = await res.json()
      setBookings(json.bookings || [])
    } catch (err) {
      setError(err.message || 'Unable to retrieve venue bookings.')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    if (token) {
      fetchOwnerBookings()
    }
  }, [fetchOwnerBookings, token])

  const filteredBookings = bookings.filter((b) => {
    if (filter === 'all') return true
    return b.booking_status === filter
  })

  const totalRevenue = bookings.reduce((sum, b) => sum + (b.total_amount || 0), 0)

  const getStatusBadge = (status) => {
    switch (status) {
      case 'confirmed':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
            <CheckCircle2 className="w-3 h-3" />
            Confirmed
          </span>
        )
      case 'completed':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-500/10 text-blue-400 border border-blue-500/25">
            <CheckCircle2 className="w-3 h-3" />
            Completed
          </span>
        )
      case 'cancelled':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-red-500/10 text-red-400 border border-red-500/25">
            <XCircle className="w-3 h-3" />
            Cancelled
          </span>
        )
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/15 text-amber-300 border border-amber-500/25">
            <Hourglass className="w-3 h-3" />
            Pending Payment
          </span>
        )
    }
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-teal-500/10 text-teal-300 border border-teal-500/25">
              <Building className="w-3 h-3 text-teal-400" />
              Venue Reservations
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Turf Bookings Management
          </h1>
          <p className="text-xs sm:text-sm text-slate-400">
            Track customer reservations and slot bookings across all your owned sports arenas.
          </p>
        </div>

        <button
          onClick={fetchOwnerBookings}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white transition-all cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Bookings</span>
        </button>
      </div>

      {/* Owner Nav */}
      <OwnerNav />

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl bg-[#0f1724] border border-slate-800">
          <div className="text-xs text-slate-400 uppercase tracking-wider mb-1">
            Total Reservations
          </div>
          <div className="text-2xl font-extrabold text-white">
            {bookings.length}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#0f1724] border border-slate-800">
          <div className="text-xs text-slate-400 uppercase tracking-wider mb-1">
            Pending Payment
          </div>
          <div className="text-2xl font-extrabold text-amber-400">
            {bookings.filter((b) => b.booking_status === 'pending').length}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#0f1724] border border-slate-800">
          <div className="text-xs text-slate-400 uppercase tracking-wider mb-1">
            Gross Booking Value
          </div>
          <div className="text-2xl font-extrabold text-emerald-400">
            ₹{totalRevenue.toLocaleString('en-IN')}
          </div>
        </div>
      </div>

      {/* Error Alert */}
      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-300 text-sm flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0" />
            <span>{error}</span>
          </div>
          <button
            onClick={fetchOwnerBookings}
            className="text-xs underline text-red-400 hover:text-red-300 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-slate-800/80">
        {[
          { key: 'all', label: 'All Bookings', count: bookings.length },
          {
            key: 'pending',
            label: 'Pending',
            count: bookings.filter((b) => b.booking_status === 'pending').length,
          },
          {
            key: 'confirmed',
            label: 'Confirmed',
            count: bookings.filter((b) => b.booking_status === 'confirmed').length,
          },
          {
            key: 'completed',
            label: 'Completed',
            count: bookings.filter((b) => b.booking_status === 'completed').length,
          },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setFilter(tab.key)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              filter === tab.key
                ? 'bg-slate-800 text-white border border-slate-700 shadow-sm'
                : 'text-slate-400 hover:text-white bg-slate-950/40 border border-transparent'
            }`}
          >
            <span>{tab.label}</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                filter === tab.key
                  ? 'bg-slate-700 text-white'
                  : 'bg-slate-900 text-slate-500'
              }`}
            >
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {/* Bookings List */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-32 rounded-2xl bg-[#0f1724]/60 border border-slate-800 animate-pulse"
            ></div>
          ))}
        </div>
      ) : filteredBookings.length === 0 ? (
        <div className="py-16 text-center text-slate-400 border border-dashed border-slate-800 rounded-2xl bg-[#0f1724]/40 p-8 space-y-3">
          <Calendar className="w-12 h-12 mx-auto text-slate-600 mb-2" />
          <h3 className="text-base font-bold text-white">No customer reservations yet</h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            When players book slots on your approved turfs, their reservations and contact details will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredBookings.map((b) => (
            <div
              key={b.id}
              className="p-5 rounded-2xl bg-[#0f1724] border border-slate-800/80 hover:border-slate-700 transition-all flex flex-col md:flex-row md:items-center justify-between gap-5 shadow-lg group"
            >
              {/* Left Side: Turf & Slot Info */}
              <div className="flex items-start gap-4">
                <div className="w-16 h-16 rounded-xl bg-slate-900 overflow-hidden flex-shrink-0 flex items-center justify-center border border-slate-800">
                  {b.turf_cover_image ? (
                    <img
                      src={b.turf_cover_image}
                      alt={b.turf_name}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        e.target.style.display = 'none'
                      }}
                    />
                  ) : (
                    <Trophy className="w-7 h-7 text-slate-600" />
                  )}
                </div>

                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-bold text-white">
                      {b.turf_name}
                    </span>
                    {getStatusBadge(b.booking_status)}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-emerald-400" />
                      <strong>{b.booking_date}</strong>
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-emerald-400" />
                      <strong>
                        {b.start_time_formatted} – {b.end_time_formatted}
                      </strong>
                      {b.duration_minutes ? (
                        <span className="text-slate-400 text-[11px]">
                          ({b.duration_minutes >= 60
                            ? `${Math.floor(b.duration_minutes / 60)}h${b.duration_minutes % 60 ? ` ${b.duration_minutes % 60}m` : ''}`
                            : `${b.duration_minutes}m`})
                        </span>
                      ) : null}
                    </span>
                    <span>•</span>
                    <span className="font-mono text-slate-400 text-[11px]">
                      {b.booking_code}
                    </span>
                  </div>

                  {/* Customer Information (Owner Access) */}
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 pt-1 border-t border-slate-800/60 mt-1">
                    <span className="flex items-center gap-1 text-slate-300 font-medium">
                      <User className="w-3 h-3 text-teal-400" />
                      {b.customer_name}
                    </span>
                    {b.customer_phone && (
                      <span className="flex items-center gap-1">
                        <Phone className="w-3 h-3 text-slate-500" />
                        <a
                          href={`tel:${b.customer_phone}`}
                          className="hover:text-emerald-400 transition-colors"
                        >
                          {b.customer_phone}
                        </a>
                      </span>
                    )}
                    {b.customer_email && (
                      <span className="flex items-center gap-1">
                        <Mail className="w-3 h-3 text-slate-500" />
                        <a
                          href={`mailto:${b.customer_email}`}
                          className="hover:text-emerald-400 transition-colors"
                        >
                          {b.customer_email}
                        </a>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Right Side: Amount */}
              <div className="flex md:flex-col items-center md:items-end justify-between border-t md:border-t-0 pt-3 md:pt-0 border-slate-800/80 gap-1 flex-shrink-0">
                <span className="text-[10px] text-slate-500 uppercase tracking-wider block">
                  Amount
                </span>
                <span className="text-xl font-extrabold text-emerald-400">
                  ₹{b.total_amount}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
