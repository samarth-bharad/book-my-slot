import { useState, useEffect, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import AdminNav from '../../components/AdminNav'
import {
  Users,
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  Building,
  Mail,
  Phone,
  MapPin,
  ShieldCheck,
  Check,
  X,
} from 'lucide-react'

export default function AdminOwners() {
  const { token } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()

  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || 'all')
  const [searchInput, setSearchInput] = useState(searchParams.get('search') || '')
  const [owners, setOwners] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [actionLoading, setActionLoading] = useState({})
  const [rejectModalOwner, setRejectModalOwner] = useState(null)
  const [rejectReason, setRejectReason] = useState('')

  const fetchOwners = useCallback(async () => {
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

      const res = await fetch(`/api/admin/owners?${params.toString()}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      if (!res.ok) {
        throw new Error(`Failed to load owner applications (HTTP ${res.status})`)
      }

      const data = await res.json()
      setOwners(data.owners || [])
    } catch (err) {
      setError(err.message || 'Error loading owner applications.')
    } finally {
      setLoading(false)
    }
  }, [statusFilter, searchInput, token, setSearchParams])

  useEffect(() => {
    if (token) {
      fetchOwners()
    }
  }, [fetchOwners, token])

  const handleStatusUpdate = async (ownerId, newStatus, reason = null) => {
    setActionLoading((prev) => ({ ...prev, [ownerId]: true }))
    try {
      const res = await fetch(`/api/admin/owners/${ownerId}/status`, {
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
      setOwners((prev) =>
        prev.map((o) =>
          o.id === ownerId
            ? {
                ...o,
                approval_status: newStatus,
                rejection_reason: reason,
              }
            : o
        )
      )

      if (rejectModalOwner?.id === ownerId) {
        setRejectModalOwner(null)
        setRejectReason('')
      }
    } catch (err) {
      alert(err.message || 'Action failed')
    } finally {
      setActionLoading((prev) => ({ ...prev, [ownerId]: false }))
    }
  }

  const handleSearchSubmit = (e) => {
    e.preventDefault()
    fetchOwners()
  }

  const getStatusBadge = (status) => {
    switch (status) {
      case 'approved':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
            <CheckCircle2 className="w-3 h-3" /> Approved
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

  const pendingCount = owners.filter((o) => o.approval_status === 'pending').length

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
          Turf Owner Applications
        </h1>
        <p className="text-xs sm:text-sm text-slate-400 mt-1">
          Review business registrations, verify arenas, and approve or reject turf owners.
        </p>
      </div>

      <AdminNav pendingOwners={pendingCount} />

      {/* Filter and Search Bar */}
      <div className="bg-[#0f1724] border border-slate-800/80 rounded-2xl p-4 sm:p-5 space-y-4">
        <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by owner name, email, phone, business name..."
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

        {/* Status Filters */}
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
              {st === 'all' ? 'All Applications' : st}
            </button>
          ))}
        </div>
      </div>

      {/* Error Notice */}
      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-300 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-400" />
          <span>{error}</span>
        </div>
      )}

      {/* Applications List */}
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
      ) : owners.length === 0 ? (
        <div className="bg-[#0f1724] border border-slate-800 rounded-2xl p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-800 text-slate-400 mx-auto flex items-center justify-center">
            <Users className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-white">No applications found</h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            No turf owner applications match the selected status or search query.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {owners.map((owner) => {
            const isActing = actionLoading[owner.id]
            const formattedDate = new Date(owner.created_at).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })

            return (
              <div
                key={owner.id}
                className="bg-[#0f1724] border border-slate-800/80 hover:border-slate-700 rounded-2xl p-5 sm:p-6 transition-all space-y-4"
              >
                {/* Header row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800/60">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base font-bold text-white">
                        {owner.business_name}
                      </h3>
                      {getStatusBadge(owner.approval_status)}
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Application ID: #{owner.id} · Registered on {formattedDate}
                    </p>
                  </div>

                  {/* Quick Action Buttons */}
                  <div className="flex items-center gap-2">
                    {owner.approval_status !== 'approved' && (
                      <button
                        onClick={() => handleStatusUpdate(owner.id, 'approved')}
                        disabled={isActing}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-md shadow-emerald-500/15 disabled:opacity-50 transition-all cursor-pointer"
                        title="Approve Turf Owner"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{isActing ? 'Updating...' : 'Approve'}</span>
                      </button>
                    )}

                    {owner.approval_status !== 'rejected' && (
                      <button
                        onClick={() => setRejectModalOwner(owner)}
                        disabled={isActing}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 disabled:opacity-50 transition-all cursor-pointer"
                        title="Reject Turf Owner"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Details Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 text-xs">
                  <div className="space-y-1">
                    <span className="text-slate-500 uppercase tracking-wider font-semibold text-[10px]">
                      Owner Name
                    </span>
                    <div className="text-slate-200 font-medium flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-slate-400" />
                      <span>{owner.owner_name}</span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="text-slate-500 uppercase tracking-wider font-semibold text-[10px]">
                      Email Address
                    </span>
                    <div className="text-slate-200 font-medium flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-slate-400" />
                      <a
                        href={`mailto:${owner.owner_email}`}
                        className="hover:text-emerald-400 underline underline-offset-2 truncate"
                      >
                        {owner.owner_email}
                      </a>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="text-slate-500 uppercase tracking-wider font-semibold text-[10px]">
                      Phone Number
                    </span>
                    <div className="text-slate-200 font-medium flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-slate-400" />
                      <span>{owner.owner_phone || 'Not provided'}</span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="text-slate-500 uppercase tracking-wider font-semibold text-[10px]">
                      Turf Listings
                    </span>
                    <div className="text-slate-200 font-medium flex items-center gap-1.5">
                      <Building className="w-3.5 h-3.5 text-slate-400" />
                      <span>{owner.turf_count} venue(s) submitted</span>
                    </div>
                  </div>
                </div>

                {/* Address and rejection notes */}
                {owner.business_address && (
                  <div className="text-xs text-slate-400 flex items-start gap-1.5 pt-1">
                    <MapPin className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0 mt-0.5" />
                    <span>Address: {owner.business_address}</span>
                  </div>
                )}

                {owner.approval_status === 'rejected' && owner.rejection_reason && (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-300">
                    <strong>Rejection Reason:</strong> {owner.rejection_reason}
                  </div>
                )}

                {owner.approval_status === 'approved' && owner.approved_by_name && (
                  <div className="text-[11px] text-slate-500 flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3 text-emerald-400" />
                    <span>Approved by {owner.approved_by_name} on {new Date(owner.approved_at).toLocaleDateString('en-IN')}</span>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Reject Modal */}
      {rejectModalOwner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-[#0f1724] border border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <XCircle className="w-5 h-5 text-red-400" />
                Reject Owner Application
              </h3>
              <button
                onClick={() => setRejectModalOwner(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-300">
              You are about to reject the application for{' '}
              <strong className="text-white">{rejectModalOwner.business_name}</strong> (Owner:{' '}
              {rejectModalOwner.owner_name}).
            </p>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-400">
                Reason for Rejection (Optional)
              </label>
              <textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g. Incomplete business address, missing commercial turf verification."
                rows={3}
                className="w-full p-3 bg-[#05080f] border border-slate-800 rounded-xl text-white text-xs placeholder-slate-500 focus:outline-none focus:border-red-500"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setRejectModalOwner(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  handleStatusUpdate(
                    rejectModalOwner.id,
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
