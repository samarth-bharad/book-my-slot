import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import OwnerNav from '../../components/OwnerNav'
import {
  Trophy,
  CheckCircle2,
  Clock,
  XCircle,
  PlusCircle,
  MapPin,
  Edit3,
  ExternalLink,
  Power,
  RefreshCw,
  AlertCircle,
  AlertTriangle,
  Activity,
} from 'lucide-react'

export default function OwnerTurfs() {
  const { token } = useAuth()
  const [turfs, setTurfs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [filter, setFilter] = useState('all') // 'all', 'approved', 'pending', 'rejected'
  const [togglingId, setTogglingId] = useState(null)
  const [actionSuccess, setActionSuccess] = useState(null)

  const fetchTurfs = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/turfs/owner/my-turfs', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      if (!res.ok) {
        throw new Error(`Failed to load your turfs (HTTP ${res.status})`)
      }

      const json = await res.json()
      setTurfs(json.turfs || [])
    } catch (err) {
      setError(err.message || 'Unable to load turfs.')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    if (token) {
      fetchTurfs()
    }
  }, [fetchTurfs, token])

  const handleToggleActive = async (turfId, currentActive) => {
    setTogglingId(turfId)
    setActionSuccess(null)
    try {
      const res = await fetch(`/api/turfs/${turfId}/toggle-active`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      const json = await res.json()
      if (!res.ok) {
        throw new Error(json.message || 'Failed to update turf status')
      }

      // Update state locally
      setTurfs((prev) =>
        prev.map((t) =>
          t.id === turfId ? { ...t, is_active: json.turf.is_active } : t
        )
      )
      setActionSuccess(json.message)
      setTimeout(() => setActionSuccess(null), 4000)
    } catch (err) {
      alert(err.message || 'Failed to toggle turf state.')
    } finally {
      setTogglingId(null)
    }
  }

  const filteredTurfs = turfs.filter((t) => {
    if (filter === 'all') return true
    return t.approval_status === filter
  })

  const pendingCount = turfs.filter((t) => t.approval_status === 'pending').length
  const approvedCount = turfs.filter((t) => t.approval_status === 'approved').length
  const rejectedCount = turfs.filter((t) => t.approval_status === 'rejected').length

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            My Turfs
          </h1>
          <p className="text-xs sm:text-sm text-slate-400">
            View, edit, activate or deactivate all sports arenas registered to your account.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchTurfs}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white transition-all cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <Link
            to="/owner/turfs/create"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-md shadow-emerald-500/20 transition-all"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>Add New Turf</span>
          </Link>
        </div>
      </div>

      {/* Owner Nav */}
      <OwnerNav pendingCount={pendingCount} />

      {/* Action Notification */}
      {actionSuccess && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs sm:text-sm flex items-center gap-2 animate-fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* Error Alert */}
      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-300 text-sm flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0" />
            <span>{error}</span>
          </div>
          <button
            onClick={fetchTurfs}
            className="text-xs underline text-red-400 hover:text-red-300 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { key: 'all', label: 'All Turfs', count: turfs.length },
          { key: 'approved', label: 'Approved', count: approvedCount },
          { key: 'pending', label: 'Pending Review', count: pendingCount },
          { key: 'rejected', label: 'Needs Revision', count: rejectedCount },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setFilter(tab.key)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
              filter === tab.key
                ? 'bg-slate-800 text-white border border-slate-700 shadow-sm'
                : 'text-slate-400 hover:text-white bg-slate-950/40 border border-slate-900'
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

      {/* Turfs Grid / List */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-80 rounded-2xl bg-[#0f1724]/60 border border-slate-800 animate-pulse"
            ></div>
          ))}
        </div>
      ) : filteredTurfs.length === 0 ? (
        <div className="py-16 text-center text-slate-400 border border-dashed border-slate-800 rounded-2xl bg-[#0f1724]/40 p-8">
          <Trophy className="w-12 h-12 mx-auto text-slate-600 mb-3" />
          <h3 className="text-base font-bold text-white mb-1">
            {filter === 'all'
              ? 'No turfs listed yet'
              : `No turfs with "${filter}" status`}
          </h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto mb-6">
            {filter === 'all'
              ? 'Add your sports venue to start receiving slot reservations and bookings.'
              : `There are currently no turfs in the ${filter} queue.`}
          </p>
          <Link
            to="/owner/turfs/create"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400 shadow-md shadow-emerald-500/20 transition-all"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Create a New Turf</span>
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredTurfs.map((turf) => {
            const sportsList = turf.sports_supported
              ? turf.sports_supported.split(',').map((s) => s.trim())
              : []

            return (
              <div
                key={turf.id}
                className="rounded-2xl bg-[#0f1724] border border-slate-800/80 hover:border-slate-700/80 transition-all flex flex-col justify-between overflow-hidden shadow-lg group"
              >
                <div>
                  {/* Image Container with Badges */}
                  <div className="relative h-44 w-full bg-slate-900 overflow-hidden">
                    {turf.cover_image ? (
                      <img
                        src={turf.cover_image}
                        alt={turf.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        onError={(e) => {
                          e.target.style.display = 'none'
                        }}
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-slate-600">
                        <Trophy className="w-10 h-10 mb-1" />
                        <span className="text-[11px]">No cover image uploaded</span>
                      </div>
                    )}

                    {/* Gradient Overlay */}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0f1724] via-transparent to-transparent"></div>

                    {/* Top Status Badge */}
                    <div className="absolute top-3 left-3 flex items-center gap-1.5">
                      {turf.approval_status === 'approved' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/30">
                          <CheckCircle2 className="w-3 h-3" />
                          Approved
                        </span>
                      )}
                      {turf.approval_status === 'pending' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500 text-slate-950 shadow-md shadow-amber-500/30">
                          <Clock className="w-3 h-3" />
                          Pending Review
                        </span>
                      )}
                      {turf.approval_status === 'rejected' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-red-500 text-white shadow-md shadow-red-500/30">
                          <XCircle className="w-3 h-3" />
                          Rejected
                        </span>
                      )}
                    </div>

                    {/* Active State Pill */}
                    <div className="absolute top-3 right-3">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border backdrop-blur-md ${
                          turf.is_active
                            ? 'bg-teal-500/20 text-teal-300 border-teal-500/30'
                            : 'bg-slate-900/80 text-slate-400 border-slate-700'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            turf.is_active ? 'bg-teal-400 animate-pulse' : 'bg-slate-500'
                          }`}
                        ></span>
                        {turf.is_active ? 'Active' : 'Deactivated'}
                      </span>
                    </div>

                    {/* Price Tag in Bottom Right of Image */}
                    <div className="absolute bottom-3 right-3 px-3 py-1 rounded-lg bg-slate-950/80 backdrop-blur-md border border-slate-800 text-xs font-bold text-white">
                      ₹{turf.price_per_hour}
                      <span className="text-[10px] text-slate-400 font-normal"> / hour</span>
                    </div>
                  </div>

                  {/* Body Content */}
                  <div className="p-5 space-y-3">
                    <div>
                      <h3 className="text-base font-bold text-white leading-snug group-hover:text-emerald-400 transition-colors">
                        {turf.name}
                      </h3>
                      <div className="flex items-center gap-1 text-xs text-slate-400 mt-1">
                        <MapPin className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                        <span className="truncate">
                          {turf.address}, {turf.city}
                        </span>
                      </div>
                    </div>

                    {/* Sports Badges */}
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {sportsList.slice(0, 3).map((sport, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-900 border border-slate-800 text-slate-300"
                        >
                          {sport}
                        </span>
                      ))}
                      {sportsList.length > 3 && (
                        <span className="px-1.5 py-0.5 rounded-md text-[11px] font-medium bg-slate-900 border border-slate-800 text-slate-500">
                          +{sportsList.length - 3} more
                        </span>
                      )}
                    </div>

                    {/* Timing & Slot info */}
                    <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-800/80">
                      <span>Hours: {turf.opening_time?.slice(0, 5)} - {turf.closing_time?.slice(0, 5)}</span>
                      <span>Slot: {turf.slot_duration_minutes || 60} mins</span>
                    </div>

                    {/* Rejection Alert Box */}
                    {turf.approval_status === 'rejected' && (
                      <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-red-300 text-xs space-y-1">
                        <div className="flex items-center gap-1.5 font-bold text-red-400">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Rejection Reason:</span>
                        </div>
                        <p className="leading-relaxed">
                          {turf.rejection_reason ||
                            'Please update venue information or address to meet platform standards.'}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Card Actions Footer */}
                <div className="p-4 bg-slate-950/60 border-t border-slate-800/80 flex items-center justify-between gap-2">
                  {/* Toggle Active Button */}
                  <button
                    onClick={() => handleToggleActive(turf.id, turf.is_active)}
                    disabled={togglingId === turf.id}
                    title={turf.is_active ? 'Deactivate this turf' : 'Activate this turf'}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 ${
                      turf.is_active
                        ? 'bg-slate-900 border border-slate-800 hover:border-amber-500/30 text-slate-300 hover:text-amber-400'
                        : 'bg-teal-500/10 border border-teal-500/20 text-teal-300 hover:bg-teal-500/20'
                    }`}
                  >
                    <Power
                      className={`w-3.5 h-3.5 ${
                        togglingId === turf.id ? 'animate-spin' : ''
                      }`}
                    />
                    <span>{turf.is_active ? 'Deactivate' : 'Activate'}</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <Link
                      to={`/owner/turfs/${turf.id}/edit`}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 hover:text-white flex items-center gap-1 transition-all"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Edit</span>
                    </Link>

                    <Link
                      to={`/turfs/${turf.id}`}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/25 flex items-center gap-1 transition-all"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>View</span>
                    </Link>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
