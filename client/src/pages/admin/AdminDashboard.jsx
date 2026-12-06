import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import AdminNav from '../../components/AdminNav'
import {
  Users,
  Building,
  Trophy,
  Clock,
  Shield,
  ArrowRight,
  RefreshCw,
  AlertCircle,
} from 'lucide-react'

export default function AdminDashboard() {
  const { token } = useAuth()
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const fetchStats = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/admin/stats', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      if (!res.ok) {
        throw new Error(`Failed to load administrative stats (HTTP ${res.status})`)
      }

      const data = await res.json()
      setStats(data.stats)
    } catch (err) {
      setError(err.message || 'Unable to connect to administrative service.')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    if (token) {
      fetchStats()
    }
  }, [fetchStats, token])

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-500/10 text-purple-300 border border-purple-500/25">
              <Shield className="w-3 h-3 text-purple-400" />
              Administrator Control Panel
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Admin Dashboard
          </h1>
          <p className="text-xs sm:text-sm text-slate-400">
            Platform governance, turf owner approvals, and venue moderation.
          </p>
        </div>

        <button
          onClick={fetchStats}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white transition-all cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Data</span>
        </button>
      </div>

      {/* Admin Subnav */}
      <AdminNav
        pendingOwners={stats?.pendingOwnerApprovals || 0}
        pendingTurfs={stats?.pendingTurfApprovals || 0}
      />

      {/* Error Banner */}
      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-300 text-sm flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0" />
            <span>{error}</span>
          </div>
          <button
            onClick={fetchStats}
            className="text-xs underline text-red-400 hover:text-red-300"
          >
            Retry
          </button>
        </div>
      )}

      {/* Pending Action Alerts */}
      {!loading && stats && (stats.pendingOwnerApprovals > 0 || stats.pendingTurfApprovals > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {stats.pendingOwnerApprovals > 0 && (
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-amber-300 font-bold text-sm">
                  <Clock className="w-4 h-4" />
                  <span>{stats.pendingOwnerApprovals} Owner Approval{stats.pendingOwnerApprovals > 1 ? 's' : ''} Pending</span>
                </div>
                <p className="text-xs text-amber-200/80">
                  New turf owner accounts are waiting for identity and business verification.
                </p>
              </div>
              <Link
                to="/admin/owners?status=pending"
                className="flex-shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-all"
              >
                <span>Review</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}

          {stats.pendingTurfApprovals > 0 && (
            <div className="p-4 rounded-2xl bg-teal-500/10 border border-teal-500/30 flex items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-teal-300 font-bold text-sm">
                  <Clock className="w-4 h-4" />
                  <span>{stats.pendingTurfApprovals} Turf Listing{stats.pendingTurfApprovals > 1 ? 's' : ''} Pending</span>
                </div>
                <p className="text-xs text-teal-200/80">
                  New sports turfs submitted by owners require quality and pricing approval.
                </p>
              </div>
              <Link
                to="/admin/turfs?status=pending"
                className="flex-shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-teal-500 hover:bg-teal-400 text-slate-950 transition-all"
              >
                <span>Review</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}
        </div>
      )}

      {/* Main Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {/* Total Registered Users */}
        <div className="bg-[#0f1724] border border-slate-800/80 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Total Users
            </span>
            <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-400 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-3xl font-extrabold text-white">
              {loading ? '—' : stats?.totalUsers?.toLocaleString() || 0}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {loading
                ? 'Loading...'
                : `${stats?.totalCustomers || 0} Customers · ${stats?.totalOwners || 0} Turf Owners`}
            </p>
          </div>
        </div>

        {/* Total Turf Owners */}
        <div className="bg-[#0f1724] border border-slate-800/80 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Turf Owners
            </span>
            <div className="w-9 h-9 rounded-xl bg-teal-500/10 text-teal-400 flex items-center justify-center">
              <Building className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-3xl font-extrabold text-white">
              {loading ? '—' : stats?.totalOwners?.toLocaleString() || 0}
            </div>
            <p className="text-xs text-slate-500 mt-1 flex items-center gap-2">
              <span className="text-emerald-400">{stats?.approvedOwners || 0} approved</span>
              <span>·</span>
              <span className="text-amber-400">{stats?.pendingOwnerApprovals || 0} pending</span>
            </p>
          </div>
        </div>

        {/* Total Turf Listings */}
        <div className="bg-[#0f1724] border border-slate-800/80 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Total Turf Listings
            </span>
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
              <Trophy className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-3xl font-extrabold text-white">
              {loading ? '—' : stats?.totalTurfs?.toLocaleString() || 0}
            </div>
            <p className="text-xs text-slate-500 mt-1 flex items-center gap-2">
              <span className="text-emerald-400">{stats?.approvedTurfs || 0} approved</span>
              <span>·</span>
              <span className="text-amber-400">{stats?.pendingTurfApprovals || 0} pending</span>
            </p>
          </div>
        </div>
      </div>

      {/* Approval Status Detailed Breakdowns */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
        {/* Owner Approval Status Breakdown */}
        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Building className="w-4 h-4 text-teal-400" />
              Owner Approvals Breakdown
            </h2>
            <Link
              to="/admin/owners"
              className="text-xs text-emerald-400 hover:text-emerald-300 font-semibold flex items-center gap-1"
            >
              <span>Manage Owners</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between p-3 rounded-xl bg-[#05080f] border border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-2.5 h-2.5 rounded-full bg-amber-400"></div>
                <span className="text-xs font-medium text-slate-300">Pending Approvals</span>
              </div>
              <span className="text-xs font-bold text-amber-400 font-mono">
                {loading ? '—' : stats?.pendingOwnerApprovals || 0}
              </span>
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl bg-[#05080f] border border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-400"></div>
                <span className="text-xs font-medium text-slate-300">Approved Owners</span>
              </div>
              <span className="text-xs font-bold text-emerald-400 font-mono">
                {loading ? '—' : stats?.approvedOwners || 0}
              </span>
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl bg-[#05080f] border border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-2.5 h-2.5 rounded-full bg-red-400"></div>
                <span className="text-xs font-medium text-slate-300">Rejected Applications</span>
              </div>
              <span className="text-xs font-bold text-red-400 font-mono">
                {loading ? '—' : stats?.rejectedOwners || 0}
              </span>
            </div>
          </div>
        </div>

        {/* Turf Listings Breakdown */}
        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Trophy className="w-4 h-4 text-emerald-400" />
              Turf Listings Breakdown
            </h2>
            <Link
              to="/admin/turfs"
              className="text-xs text-emerald-400 hover:text-emerald-300 font-semibold flex items-center gap-1"
            >
              <span>Manage Turfs</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between p-3 rounded-xl bg-[#05080f] border border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-2.5 h-2.5 rounded-full bg-amber-400"></div>
                <span className="text-xs font-medium text-slate-300">Pending Approvals</span>
              </div>
              <span className="text-xs font-bold text-amber-400 font-mono">
                {loading ? '—' : stats?.pendingTurfApprovals || 0}
              </span>
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl bg-[#05080f] border border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-400"></div>
                <span className="text-xs font-medium text-slate-300">Approved Public Turfs</span>
              </div>
              <span className="text-xs font-bold text-emerald-400 font-mono">
                {loading ? '—' : stats?.approvedTurfs || 0}
              </span>
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl bg-[#05080f] border border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-2.5 h-2.5 rounded-full bg-red-400"></div>
                <span className="text-xs font-medium text-slate-300">Rejected Turfs</span>
              </div>
              <span className="text-xs font-bold text-red-400 font-mono">
                {loading ? '—' : stats?.rejectedTurfs || 0}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
