import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import OwnerNav from '../../components/OwnerNav'
import {
  Trophy,
  CheckCircle2,
  Clock,
  XCircle,
  Calendar,
  Building,
  PlusCircle,
  ArrowRight,
  RefreshCw,
  AlertCircle,
  MapPin,
  ExternalLink,
  Edit3,
} from 'lucide-react'

export default function OwnerDashboard() {
  const { token, user } = useAuth()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [isPendingApproval, setIsPendingApproval] = useState(false)

  const fetchDashboardData = useCallback(async () => {
    setLoading(true)
    setError(null)
    setIsPendingApproval(false)
    try {
      const res = await fetch('/api/turfs/owner/dashboard', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      const json = await res.json()

      if (res.status === 403 && (json.code === 'OWNER_NOT_APPROVED' || json.message?.includes('pending'))) {
        setIsPendingApproval(true)
        setData(json)
        return
      }

      if (!res.ok) {
        throw new Error(json.message || `Failed to load dashboard (HTTP ${res.status})`)
      }

      setData(json)
    } catch (err) {
      setError(err.message || 'Unable to connect to owner service.')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    if (token) {
      fetchDashboardData()
    }
  }, [fetchDashboardData, token])

  const stats = data?.stats || {
    totalTurfs: 0,
    approvedTurfs: 0,
    pendingTurfs: 0,
    rejectedTurfs: 0,
    totalBookings: 0,
  }

  const statCards = [
    {
      title: 'Total Turfs',
      value: stats.totalTurfs,
      icon: Trophy,
      color: 'text-emerald-400',
      bgColor: 'bg-emerald-500/10',
      borderColor: 'border-emerald-500/20',
      description: 'Total managed properties',
    },
    {
      title: 'Approved Turfs',
      value: stats.approvedTurfs,
      icon: CheckCircle2,
      color: 'text-teal-400',
      bgColor: 'bg-teal-500/10',
      borderColor: 'border-teal-500/20',
      description: 'Active & live for booking',
    },
    {
      title: 'Pending Review',
      value: stats.pendingTurfs,
      icon: Clock,
      color: 'text-amber-400',
      bgColor: 'bg-amber-500/10',
      borderColor: 'border-amber-500/20',
      description: 'Awaiting administrator audit',
    },
    {
      title: 'Rejected Listings',
      value: stats.rejectedTurfs,
      icon: XCircle,
      color: 'text-red-400',
      bgColor: 'bg-red-500/10',
      borderColor: 'border-red-500/20',
      description: 'Requires owner revision',
    },
    {
      title: 'Total Bookings',
      value: stats.totalBookings,
      icon: Calendar,
      color: 'text-blue-400',
      bgColor: 'bg-blue-500/10',
      borderColor: 'border-blue-500/20',
      description: 'Completed & confirmed slots',
    },
  ]

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-teal-500/10 text-teal-300 border border-teal-500/25">
              <Building className="w-3 h-3 text-teal-400" />
              Turf Owner Portal
            </span>
            {data?.owner?.business_name && (
              <span className="text-xs text-slate-400 font-medium">
                • {data.owner.business_name}
              </span>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Owner Dashboard
          </h1>
          <p className="text-xs sm:text-sm text-slate-400">
            Monitor venue performance, track review status, and manage your arenas.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchDashboardData}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white transition-all cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          {!isPendingApproval && (
            <Link
              to="/owner/turfs/create"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-md shadow-emerald-500/20 transition-all"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Add New Turf</span>
            </Link>
          )}
        </div>
      </div>

      {/* Owner Nav */}
      <OwnerNav pendingCount={stats.pendingTurfs} />

      {/* Account Pending Approval Banner */}
      {isPendingApproval && (
        <div className="p-6 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-200 space-y-3">
          <div className="flex items-start gap-3">
            <Clock className="w-6 h-6 text-amber-400 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="text-base font-bold text-white">
                Turf Owner Account Pending Administrator Approval
              </h3>
              <p className="text-xs sm:text-sm text-amber-300/90 mt-1 leading-relaxed">
                Your turf owner profile is currently undergoing verification by our administration team.
                Once approved, you will have complete access to create and manage turf listings, configure
                pricing, and upload venue media.
              </p>
              <div className="mt-3 text-xs text-slate-400">
                Registered business: <span className="text-white font-medium">{user?.owner?.business_name || 'Sports Arena'}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* General Error Banner */}
      {error && !isPendingApproval && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-300 text-sm flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0" />
            <span>{error}</span>
          </div>
          <button
            onClick={fetchDashboardData}
            className="text-xs underline text-red-400 hover:text-red-300 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Stats Cards Grid */}
      {!isPendingApproval && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
            {statCards.map((card, idx) => {
              const Icon = card.icon
              return (
                <div
                  key={idx}
                  className={`p-5 rounded-2xl bg-[#0f1724]/90 border ${card.borderColor} backdrop-blur-sm transition-all hover:translate-y-[-2px]`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-semibold text-slate-400 tracking-wide uppercase">
                      {card.title}
                    </span>
                    <div className={`p-2 rounded-xl ${card.bgColor} ${card.color}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                    {loading ? (
                      <span className="inline-block w-8 h-7 bg-slate-800 rounded animate-pulse"></span>
                    ) : (
                      card.value
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">{card.description}</p>
                </div>
              )
            })}
          </div>

          {/* Quick Actions & Recent Turfs */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Quick Actions Card */}
            <div className="p-6 rounded-2xl bg-[#0f1724]/90 border border-slate-800/80 flex flex-col justify-between">
              <div>
                <h3 className="text-base font-bold text-white mb-1">Quick Actions</h3>
                <p className="text-xs text-slate-400 mb-5">
                  Streamlined shortcuts for everyday venue operations.
                </p>

                <div className="space-y-3">
                  <Link
                    to="/owner/turfs/create"
                    className="flex items-center justify-between p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 hover:border-emerald-500/40 text-slate-200 hover:text-white transition-all group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
                        <PlusCircle className="w-4 h-4" />
                      </div>
                      <div className="text-left">
                        <div className="text-xs sm:text-sm font-semibold">List a New Arena</div>
                        <div className="text-[11px] text-slate-400">Map coordinates, amenities & photos</div>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-emerald-400 group-hover:translate-x-1 transition-all" />
                  </Link>

                  <Link
                    to="/owner/turfs"
                    className="flex items-center justify-between p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 hover:border-teal-500/40 text-slate-200 hover:text-white transition-all group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-teal-500/10 text-teal-400 flex items-center justify-center">
                        <Trophy className="w-4 h-4" />
                      </div>
                      <div className="text-left">
                        <div className="text-xs sm:text-sm font-semibold">Manage All Turfs</div>
                        <div className="text-[11px] text-slate-400">Edit info, photos & toggle active</div>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-teal-400 group-hover:translate-x-1 transition-all" />
                  </Link>

                  <Link
                    to="/owner/bookings"
                    className="flex items-center justify-between p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 hover:border-blue-500/40 text-slate-200 hover:text-white transition-all group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-blue-500/10 text-blue-400 flex items-center justify-center">
                        <Calendar className="w-4 h-4" />
                      </div>
                      <div className="text-left">
                        <div className="text-xs sm:text-sm font-semibold">Venue Reservations</div>
                        <div className="text-[11px] text-slate-400">Customer bookings & slot schedule</div>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-blue-400 group-hover:translate-x-1 transition-all" />
                  </Link>

                  <Link
                    to="/turfs"
                    className="flex items-center justify-between p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 hover:border-purple-500/40 text-slate-200 hover:text-white transition-all group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-purple-500/10 text-purple-400 flex items-center justify-center">
                        <ExternalLink className="w-4 h-4" />
                      </div>
                      <div className="text-left">
                        <div className="text-xs sm:text-sm font-semibold">Public Turf Directory</div>
                        <div className="text-[11px] text-slate-400">See how customers view listings</div>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-purple-400 group-hover:translate-x-1 transition-all" />
                  </Link>
                </div>
              </div>

              {/* Owner Info Footer */}
              <div className="pt-5 mt-5 border-t border-slate-800/80 text-xs text-slate-400">
                Logged in as <span className="text-white font-medium">{user?.email}</span>
              </div>
            </div>

            {/* Recent Turfs Card */}
            <div className="lg:col-span-2 p-6 rounded-2xl bg-[#0f1724]/90 border border-slate-800/80">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-base font-bold text-white">Your Recent Turfs</h3>
                  <p className="text-xs text-slate-400">Recently registered and submitted arenas.</p>
                </div>
                <Link
                  to="/owner/turfs"
                  className="text-xs text-emerald-400 hover:text-emerald-300 font-semibold flex items-center gap-1"
                >
                  <span>View All ({stats.totalTurfs})</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {loading ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-16 rounded-xl bg-slate-900/60 animate-pulse"></div>
                  ))}
                </div>
              ) : !data?.recentTurfs || data.recentTurfs.length === 0 ? (
                <div className="py-12 text-center text-slate-400 border border-dashed border-slate-800 rounded-xl">
                  <Trophy className="w-8 h-8 mx-auto text-slate-600 mb-2" />
                  <p className="text-sm font-medium text-slate-300">No turfs listed yet</p>
                  <p className="text-xs text-slate-500 mt-1 mb-4">
                    Get started by registering your first sports turf.
                  </p>
                  <Link
                    to="/owner/turfs/create"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition-all"
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    <span>Create Your First Turf</span>
                  </Link>
                </div>
              ) : (
                <div className="space-y-3">
                  {data.recentTurfs.map((turf) => (
                    <div
                      key={turf.id}
                      className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800/80 hover:border-slate-700 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-lg bg-slate-800 overflow-hidden flex-shrink-0 flex items-center justify-center">
                          {turf.cover_image ? (
                            <img
                              src={turf.cover_image}
                              alt={turf.name}
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                e.target.style.display = 'none'
                              }}
                            />
                          ) : (
                            <Trophy className="w-5 h-5 text-slate-600" />
                          )}
                        </div>
                        <div>
                          <div className="text-sm font-bold text-white flex items-center gap-2">
                            <span>{turf.name}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                turf.approval_status === 'approved'
                                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
                                  : turf.approval_status === 'pending'
                                  ? 'bg-amber-500/10 text-amber-400 border-amber-500/25'
                                  : 'bg-red-500/10 text-red-400 border-red-500/25'
                              }`}
                            >
                              {turf.approval_status?.toUpperCase()}
                            </span>
                            {!turf.is_active && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-800 text-slate-400 border border-slate-700">
                                Inactive
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-3 text-xs text-slate-400 mt-1">
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-slate-500" />
                              {turf.city}
                            </span>
                            <span>•</span>
                            <span className="font-semibold text-slate-300">
                              ₹{turf.price_per_hour}/hr
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-auto">
                        <Link
                          to={`/owner/turfs/${turf.id}/edit`}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1 transition-all"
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
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
