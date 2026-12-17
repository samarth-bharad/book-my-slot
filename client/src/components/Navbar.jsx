import { useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { LogOut, User, Shield, Building, Menu, X, Compass, Calendar } from 'lucide-react'

export default function Navbar() {
  const { user, isAuthenticated, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const handleLogout = () => {
    logout()
    navigate('/')
    setMobileMenuOpen(false)
  }

  const isActive = (path) => location.pathname === path

  const getRoleBadge = () => {
    if (!user) return null

    switch (user.role) {
      case 'admin':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-500/10 text-purple-300 border border-purple-500/25">
            <Shield className="w-3 h-3 text-purple-400" />
            Admin
          </span>
        )
      case 'owner':
        return (
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-teal-500/10 text-teal-300 border border-teal-500/25">
              <Building className="w-3 h-3 text-teal-400" />
              Turf Owner
            </span>
            {user.owner?.approval_status === 'pending' && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-500/15 text-amber-300 border border-amber-500/25">
                Pending Approval
              </span>
            )}
          </div>
        )
      default:
        return (
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
              <User className="w-3 h-3 text-emerald-400" />
              Customer
            </span>
            {!user.email_verified && (
              <Link
                to="/verify-email"
                className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-500/15 text-amber-300 border border-amber-500/25 hover:bg-amber-500/25 transition-colors"
                title="Verify your email address"
              >
                Unverified
              </Link>
            )}
          </div>
        )
    }
  }

  return (
    <header className="w-full bg-[#080c14]/90 backdrop-blur-md border-b border-slate-800/80 sticky top-0 z-50">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between">
        {/* Brand Logo */}
        <Link to="/" className="flex items-center gap-3 group">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-600 to-emerald-400 flex items-center justify-center font-black text-slate-950 text-lg shadow-md shadow-emerald-500/15 group-hover:scale-105 transition-all">
            B
          </div>
          <span className="text-base sm:text-lg font-bold tracking-tight text-white">
            Book My Slot
          </span>
        </Link>

        {/* Desktop Navigation Links */}
        <nav className="hidden md:flex items-center gap-6">
          <Link
            to="/"
            className={`text-sm font-medium transition-colors ${
              isActive('/') ? 'text-emerald-400' : 'text-slate-300 hover:text-white'
            }`}
          >
            Home
          </Link>

          <Link
            to="/turfs"
            className={`text-sm font-medium transition-colors flex items-center gap-1 ${
              location.pathname.startsWith('/turfs') ? 'text-emerald-400' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Compass className="w-3.5 h-3.5" /> Explore Turfs
          </Link>

          {isAuthenticated && user?.role === 'admin' && (
            <Link
              to="/admin"
              className={`text-sm font-semibold transition-colors flex items-center gap-1.5 ${
                location.pathname.startsWith('/admin')
                  ? 'text-purple-400'
                  : 'text-purple-300/80 hover:text-purple-300'
              }`}
            >
              <Shield className="w-3.5 h-3.5 text-purple-400" /> Admin Dashboard
            </Link>
          )}

          {isAuthenticated && user?.role === 'owner' && (
            <Link
              to="/owner/dashboard"
              className={`text-sm font-semibold transition-colors flex items-center gap-1.5 ${
                location.pathname.startsWith('/owner')
                  ? 'text-teal-400'
                  : 'text-teal-300/80 hover:text-teal-300'
              }`}
            >
              <Building className="w-3.5 h-3.5 text-teal-400" /> Owner Dashboard
            </Link>
          )}

          {isAuthenticated && user?.role === 'customer' && (
            <Link
              to="/my-bookings"
              className={`text-sm font-semibold transition-colors flex items-center gap-1.5 ${
                location.pathname.startsWith('/my-bookings')
                  ? 'text-emerald-400'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Calendar className="w-3.5 h-3.5 text-emerald-400" /> My Bookings
            </Link>
          )}

          {!isAuthenticated && (
            <Link
              to="/register?role=owner"
              className="text-sm font-medium text-slate-300 hover:text-white transition-colors"
            >
              List a Turf
            </Link>
          )}

          {isAuthenticated ? (
            <div className="flex items-center gap-4 pl-4 border-l border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-slate-800/80 border border-slate-700 flex items-center justify-center text-xs font-bold text-slate-200">
                  {user.full_name?.charAt(0)?.toUpperCase() || 'U'}
                </div>
                <div className="text-left">
                  <div className="text-sm font-medium text-white leading-tight">
                    {user.full_name}
                  </div>
                  <div className="mt-0.5">{getRoleBadge()}</div>
                </div>
              </div>

              <button
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-400 hover:text-red-400 hover:bg-red-500/10 border border-transparent hover:border-red-500/20 transition-all cursor-pointer"
                title="Log out of your account"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Logout</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3 pl-4 border-l border-slate-800">
              <Link
                to="/login"
                className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-300 hover:text-white hover:bg-slate-900/80 border border-slate-800 transition-all"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 shadow-md shadow-emerald-500/20 transition-all"
              >
                Register
              </Link>
            </div>
          )}
        </nav>

        {/* Mobile Menu Button */}
        <button
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="md:hidden p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-900 focus:outline-none"
          aria-label="Toggle navigation menu"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Dropdown */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-slate-800 bg-[#080c14]/98 px-4 py-4 space-y-4">
          <Link
            to="/"
            onClick={() => setMobileMenuOpen(false)}
            className="block text-sm font-medium text-slate-300 hover:text-white py-1"
          >
            Home
          </Link>

          <Link
            to="/turfs"
            onClick={() => setMobileMenuOpen(false)}
            className="block text-sm font-medium text-emerald-400 hover:text-emerald-300 py-1 flex items-center gap-1.5"
          >
            <Compass className="w-3.5 h-3.5" /> Explore Turfs
          </Link>

          {isAuthenticated && user?.role === 'admin' && (
            <Link
              to="/admin"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-sm font-semibold text-purple-400 hover:text-purple-300 py-1 flex items-center gap-1.5"
            >
              <Shield className="w-3.5 h-3.5" /> Admin Dashboard
            </Link>
          )}

          {isAuthenticated && user?.role === 'owner' && (
            <Link
              to="/owner/dashboard"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-sm font-semibold text-teal-400 hover:text-teal-300 py-1 flex items-center gap-1.5"
            >
              <Building className="w-3.5 h-3.5" /> Owner Dashboard
            </Link>
          )}

          {isAuthenticated && user?.role === 'customer' && (
            <Link
              to="/my-bookings"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-sm font-semibold text-emerald-400 hover:text-emerald-300 py-1 flex items-center gap-1.5"
            >
              <Calendar className="w-3.5 h-3.5" /> My Bookings
            </Link>
          )}

          {!isAuthenticated && (
            <Link
              to="/register?role=owner"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-sm font-medium text-slate-300 hover:text-white py-1"
            >
              List a Turf
            </Link>
          )}

          {isAuthenticated ? (
            <div className="pt-3 border-t border-slate-800 space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center font-bold text-slate-200">
                  {user.full_name?.charAt(0)?.toUpperCase() || 'U'}
                </div>
                <div>
                  <div className="text-sm font-semibold text-white">{user.full_name}</div>
                  <div className="text-xs text-slate-400">{user.email}</div>
                  <div className="mt-1">{getRoleBadge()}</div>
                </div>
              </div>
              <button
                onClick={handleLogout}
                className="w-full mt-2 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium text-red-400 bg-red-500/10 border border-red-500/20 hover:bg-red-500/20 transition-all cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Log Out</span>
              </button>
            </div>
          ) : (
            <div className="pt-3 border-t border-slate-800 flex flex-col gap-2">
              <Link
                to="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full text-center py-2.5 rounded-xl text-sm font-semibold text-slate-200 bg-slate-900 border border-slate-800"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full text-center py-2.5 rounded-xl text-sm font-semibold bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20"
              >
                Register
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  )
}
