import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import {
  Calendar,
  Clock,
  MapPin,
  Trophy,
  RefreshCw,
  AlertCircle,
  ExternalLink,
  Tag,
  CheckCircle2,
  Hourglass,
  XCircle,
  ArrowRight,
} from 'lucide-react'

export default function MyBookings() {
  const { token, user } = useAuth()
  const [bookings, setBookings] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [filter, setFilter] = useState('all') // 'all', 'pending', 'confirmed', 'completed', 'cancelled'

  const fetchBookings = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/bookings/my-bookings', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      if (!res.ok) {
        throw new Error(`Failed to load bookings (HTTP ${res.status})`)
      }

      const json = await res.json()
      setBookings(json.bookings || [])
    } catch (err) {
      setError(err.message || 'Unable to load booking history.')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    if (token) {
      fetchBookings()
    }
  }, [fetchBookings, token])

  const filteredBookings = bookings.filter((b) => {
    if (filter === 'all') return true
    return b.booking_status === filter
  })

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
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
              <Calendar className="w-3 h-3 text-emerald-400" />
              Customer Reservations
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            My Bookings
          </h1>
          <p className="text-xs sm:text-sm text-slate-400">
            View upcoming and past turf slot reservations across your account.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchBookings}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white transition-all cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <Link
            to="/turfs"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-md shadow-emerald-500/20 transition-all"
          >
            <span>Book Another Turf</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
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
            onClick={fetchBookings}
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
            label: 'Pending Payment',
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
          {
            key: 'cancelled',
            label: 'Cancelled',
            count: bookings.filter((b) => b.booking_status === 'cancelled').length,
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
          <h3 className="text-base font-bold text-white">No bookings found</h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            {filter === 'all'
              ? 'You have not made any turf reservations yet. Find an arena and book your preferred slot!'
              : `You have no bookings under status "${filter}".`}
          </p>
          <div className="pt-2">
            <Link
              to="/turfs"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-md shadow-emerald-500/20 transition-all"
            >
              <span>Explore Available Turfs</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredBookings.map((b) => (
            <div
              key={b.id}
              className="p-5 rounded-2xl bg-[#0f1724] border border-slate-800/80 hover:border-slate-700 transition-all flex flex-col md:flex-row md:items-center justify-between gap-5 shadow-lg group"
            >
              {/* Left Details */}
              <div className="flex items-start gap-4">
                <div className="w-20 h-20 rounded-xl bg-slate-900 overflow-hidden flex-shrink-0 flex items-center justify-center border border-slate-800">
                  {b.turf_cover_image ? (
                    <img
                      src={b.turf_cover_image}
                      alt={b.turf_name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      onError={(e) => {
                        e.target.style.display = 'none'
                      }}
                    />
                  ) : (
                    <Trophy className="w-8 h-8 text-slate-600" />
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/turfs/${b.turf_id}`}
                      className="text-base font-bold text-white hover:text-emerald-400 transition-colors flex items-center gap-1"
                    >
                      <span>{b.turf_name}</span>
                      <ExternalLink className="w-3.5 h-3.5 opacity-60" />
                    </Link>
                    {getStatusBadge(b.booking_status)}
                  </div>

                  <div className="flex items-center gap-1 text-xs text-slate-400">
                    <MapPin className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                    <span>
                      {b.turf_address}, {b.turf_city}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs pt-1">
                    <div className="flex items-center gap-1.5 text-slate-300">
                      <Calendar className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="font-semibold">{b.booking_date}</span>
                    </div>

                    <div className="flex items-center gap-1.5 text-slate-300">
                      <Clock className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="font-semibold">
                        {b.start_time_formatted} – {b.end_time_formatted}
                      </span>
                      {b.duration_minutes ? (
                        <span className="text-slate-400 text-[11px]">
                          ({b.duration_minutes >= 60
                            ? `${Math.floor(b.duration_minutes / 60)}h${b.duration_minutes % 60 ? ` ${b.duration_minutes % 60}m` : ''}`
                            : `${b.duration_minutes}m`})
                        </span>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-1 text-slate-400 font-mono text-[11px]">
                      <Tag className="w-3 h-3 text-slate-500" />
                      <span>{b.booking_code}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Side Amount & Action */}
              <div className="flex md:flex-col items-center md:items-end justify-between border-t md:border-t-0 pt-3 md:pt-0 border-slate-800/80 gap-2 flex-shrink-0">
                <div className="text-left md:text-right">
                  <span className="text-[10px] text-slate-500 uppercase tracking-wider block">
                    Total Amount
                  </span>
                  <span className="text-xl font-extrabold text-emerald-400">
                    ₹{b.total_amount}
                  </span>
                </div>

                <Link
                  to={`/turfs/${b.turf_id}`}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white flex items-center gap-1.5 transition-all"
                >
                  <span>Turf Details</span>
                  <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
