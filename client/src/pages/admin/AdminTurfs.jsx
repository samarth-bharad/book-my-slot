import { useState, useEffect, useCallback } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import AdminNav from '../../components/AdminNav'
import {
  Trophy,
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  MapPin,
  Calendar,
  Building,
  ExternalLink,
  Check,
  X,
  Image as ImageIcon,
} from 'lucide-react'

export default function AdminTurfs() {
  const { token } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()

  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || 'all')
  const [searchInput, setSearchInput] = useState(searchParams.get('search') || '')
  const [turfs, setTurfs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [actionLoading, setActionLoading] = useState({})
  const [rejectModalTurf, setRejectModalTurf] = useState(null)
  const [rejectReason, setRejectReason] = useState('')

  const fetchTurfs = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      if (statusFilter && statusFilter !== 'all') {
        params.set('status', statusFilter)
      }
      if (searchInput.trim()) {
        params.set('search', searchInput.trim())
      }

      setSearchParams(params, { replace: true })

      const res = await fetch(`/api/admin/turfs?${params.toString()}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      if (!res.ok) {
        throw new Error(`Failed to load turf submissions (HTTP ${res.status})`)
      }

      const data = await res.json()
      setTurfs(data.turfs || [])
    } catch (err) {
      setError(err.message || 'Error loading turf listings.')
    } finally {
      setLoading(false)
    }
  }, [statusFilter, searchInput, token, setSearchParams])

  useEffect(() => {
    if (token) {
      fetchTurfs()
    }
  }, [fetchTurfs, token])

  const handleStatusUpdate = async (turfId, newStatus, reason = null) => {
    setActionLoading((prev) => ({ ...prev, [turfId]: true }))
    try {
      const res = await fetch(`/api/admin/turfs/${turfId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status: newStatus,
          rejection_reason: reason,
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.message || `Failed to update status to ${newStatus}`)
      }

      // Update local state instantly
      setTurfs((prev) =>
        prev.map((t) =>
          t.id === turfId
            ? {
                ...t,
                approval_status: newStatus,
                rejection_reason: reason,
              }
            : t
        )
      )

      if (rejectModalTurf?.id === turfId) {
        setRejectModalTurf(null)
        setRejectReason('')
      }
    } catch (err) {
      alert(err.message || 'Action failed')
    } finally {
      setActionLoading((prev) => ({ ...prev, [turfId]: false }))
    }
  }

  const handleSearchSubmit = (e) => {
    e.preventDefault()
    fetchTurfs()
  }

  const getStatusBadge = (status) => {
    switch (status) {
      case 'approved':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
            <CheckCircle2 className="w-3 h-3" /> Approved &amp; Public
          </span>
        )
      case 'rejected':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-500/10 text-red-400 border border-red-500/30">
            <XCircle className="w-3 h-3" /> Rejected
          </span>
        )
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
            <Clock className="w-3 h-3" /> Pending Review
          </span>
        )
    }
  }

  const pendingCount = turfs.filter((t) => t.approval_status === 'pending').length

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
          Turf Listings Moderation
        </h1>
        <p className="text-xs sm:text-sm text-slate-400 mt-1">
          Review sports venue submissions, verify pricing and facilities, and manage public listings.
        </p>
      </div>

      <AdminNav pendingTurfs={pendingCount} />

      {/* Filter & Search Bar */}
      <div className="bg-[#0f1724] border border-slate-800/80 rounded-2xl p-4 sm:p-5 space-y-4">
        <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by turf name, city, arena, owner name..."
              className="w-full pl-10 pr-4 py-2.5 bg-[#05080f] border border-slate-800 rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-colors"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-all cursor-pointer"
          >
            Search
          </button>
        </form>

        {/* Status Filter Pills */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-800/80">
          <span className="text-xs text-slate-400 font-medium mr-1">Filter Status:</span>
          {['all', 'pending', 'approved', 'rejected'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize transition-all cursor-pointer ${
                statusFilter === st
                  ? 'bg-emerald-500 text-slate-950 shadow-sm shadow-emerald-500/20'
                  : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              {st === 'all' ? 'All Turfs' : st}
            </button>
          ))}
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-300 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-400" />
          <span>{error}</span>
        </div>
      )}

      {/* Turfs List */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="bg-[#0f1724] border border-slate-800 rounded-2xl p-6 animate-pulse space-y-3"
            >
              <div className="h-5 bg-slate-800 rounded w-1/3"></div>
              <div className="h-4 bg-slate-800/60 rounded w-1/2"></div>
              <div className="h-4 bg-slate-800/40 rounded w-2/3"></div>
            </div>
          ))}
        </div>
      ) : turfs.length === 0 ? (
        <div className="bg-[#0f1724] border border-slate-800 rounded-2xl p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-800 text-slate-400 mx-auto flex items-center justify-center">
            <Trophy className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-white">No turf listings found</h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            No turf submissions match the selected status or search filter.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {turfs.map((turf) => {
            const isActing = actionLoading[turf.id]
            const formattedDate = new Date(turf.created_at).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })

            const sports = turf.sports_supported
              ? turf.sports_supported.split(',').map((s) => s.trim()).filter(Boolean)
              : []

            return (
              <div
                key={turf.id}
                className="bg-[#0f1724] border border-slate-800/80 hover:border-slate-700 rounded-2xl p-5 sm:p-6 transition-all space-y-4"
              >
                {/* Header Row */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-slate-800/60">
                  <div className="flex items-start gap-4">
                    {/* Cover photo or placeholder */}
                    <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden bg-slate-900 border border-slate-800 flex-shrink-0 relative">
                      {turf.cover_image ? (
                        <img
                          src={turf.cover_image}
                          alt={turf.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-slate-600 text-xs">
                          <ImageIcon className="w-6 h-6 mb-1 text-slate-700" />
                          <span>No photo</span>
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base sm:text-lg font-bold text-white">
                          {turf.name}
                        </h3>
                        {getStatusBadge(turf.approval_status)}
                      </div>

                      <p className="text-xs text-slate-400 flex items-center gap-1.5 mt-1">
                        <MapPin className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                        <span>{[turf.address, turf.city, turf.state, turf.pincode].filter(Boolean).join(', ')}</span>
                      </p>

                      <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1.5">
                        <Calendar className="w-3 h-3 text-slate-400" />
                        <span>Submitted on {formattedDate}</span>
                      </p>
                    </div>
                  </div>

                  {/* Actions & Price */}
                  <div className="flex flex-col sm:items-end gap-3 flex-shrink-0">
                    <div className="text-right">
                      <div className="text-lg font-extrabold text-emerald-400 flex items-center sm:justify-end gap-0.5">
                        <span>₹{Number(turf.price_per_hour || 0).toLocaleString('en-IN')}</span>
                        <span className="text-xs text-slate-400 font-normal">/hr</span>
                      </div>
                      <span className="text-[11px] text-slate-500">
                        {turf.opening_time?.slice(0, 5)} - {turf.closing_time?.slice(0, 5)} ({turf.slot_duration_minutes || 60}m slots)
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <Link
                        to={`/turfs/${turf.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-900 border border-slate-800 text-slate-300 hover:text-white"
                        title="Preview Public Details Page"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Preview</span>
                      </Link>

                      {turf.approval_status !== 'approved' && (
                        <button
                          onClick={() => handleStatusUpdate(turf.id, 'approved')}
                          disabled={isActing}
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-md shadow-emerald-500/15 disabled:opacity-50 transition-all cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{isActing ? '...' : 'Approve'}</span>
                        </button>
                      )}

                      {turf.approval_status !== 'rejected' && (
                        <button
                          onClick={() => setRejectModalTurf(turf)}
                          disabled={isActing}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 disabled:opacity-50 transition-all cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Sports and Owner Info */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <span className="text-slate-500 uppercase tracking-wider font-semibold text-[10px] block mb-1.5">
                      Sports Supported
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {sports.map((sp) => (
                        <span
                          key={sp}
                          className="px-2.5 py-0.5 rounded-lg text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                        >
                          {sp}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="text-slate-500 uppercase tracking-wider font-semibold text-[10px] block mb-1.5">
                      Managed By
                    </span>
                    <div className="space-y-0.5 text-slate-300">
                      <div className="font-semibold text-white flex items-center gap-1.5">
                        <Building className="w-3.5 h-3.5 text-teal-400" />
                        <span>{turf.owner_business_name}</span>
                      </div>
                      <div className="text-slate-400 flex items-center gap-2">
                        <span>Contact: {turf.owner_name}</span>
                        {turf.owner_phone && <span>· {turf.owner_phone}</span>}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Additional gallery previews if more than 1 image */}
                {turf.images && turf.images.length > 1 && (
                  <div className="pt-2">
                    <span className="text-slate-500 uppercase tracking-wider font-semibold text-[10px] block mb-1.5">
                      Gallery Photos ({turf.images.length})
                    </span>
                    <div className="flex items-center gap-2 overflow-x-auto pb-1">
                      {turf.images.map((img) => (
                        <a
                          key={img.id}
                          href={img.image_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-14 h-14 rounded-lg overflow-hidden bg-slate-900 border border-slate-800 flex-shrink-0 hover:border-emerald-500 transition-colors"
                        >
                          <img
                            src={img.image_url}
                            alt="Gallery"
                            className="w-full h-full object-cover"
                          />
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Rejection Notice */}
                {turf.approval_status === 'rejected' && turf.rejection_reason && (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-300">
                    <strong>Rejection Reason:</strong> {turf.rejection_reason}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Reject Modal */}
      {rejectModalTurf && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-[#0f1724] border border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <XCircle className="w-5 h-5 text-red-400" />
                Reject Turf Listing
              </h3>
              <button
                onClick={() => setRejectModalTurf(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-300">
              You are about to reject the listing for{' '}
              <strong className="text-white">{rejectModalTurf.name}</strong> ({rejectModalTurf.city}).
            </p>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-400">
                Reason for Rejection (Optional)
              </label>
              <textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g. Unverified GPS coordinates, missing ground photos, or duplicate listing."
                rows={3}
                className="w-full p-3 bg-[#05080f] border border-slate-800 rounded-xl text-white text-xs placeholder-slate-500 focus:outline-none focus:border-red-500"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setRejectModalTurf(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  handleStatusUpdate(
                    rejectModalTurf.id,
                    'rejected',
                    rejectReason.trim() || undefined
                  )
                }
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-red-500 hover:bg-red-400 text-white shadow-md shadow-red-500/20"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
