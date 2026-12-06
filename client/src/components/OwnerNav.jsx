import { Link, useLocation } from 'react-router-dom'
import { LayoutDashboard, Trophy, PlusCircle, Calendar } from 'lucide-react'

export default function OwnerNav({ pendingCount = 0 }) {
  const location = useLocation()
  const path = location.pathname

  const navItems = [
    {
      to: '/owner/dashboard',
      label: 'Overview',
      icon: LayoutDashboard,
      active: path === '/owner/dashboard',
      badge: null,
    },
    {
      to: '/owner/turfs',
      label: 'My Turfs',
      icon: Trophy,
      active: path === '/owner/turfs',
      badge: pendingCount > 0 ? `${pendingCount} Pending` : null,
      badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
    },
    {
      to: '/owner/turfs/create',
      label: 'Add New Turf',
      icon: PlusCircle,
      active: path === '/owner/turfs/create',
      badge: null,
    },
    {
      to: '/owner/bookings',
      label: 'Venue Bookings',
      icon: Calendar,
      active: path === '/owner/bookings',
      badge: null,
    },
  ]

  return (
    <div className="flex items-center gap-2 border-b border-slate-800 pb-4 mb-8 overflow-x-auto">
      {navItems.map((item) => {
        const Icon = item.icon
        return (
          <Link
            key={item.to}
            to={item.to}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
              item.active
                ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/15'
                : 'bg-slate-900/60 border border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
            }`}
          >
            <Icon className="w-4 h-4" />
            <span>{item.label}</span>
            {item.badge && (
              <span
                className={`ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${
                  item.active
                    ? 'bg-slate-950/20 text-slate-950 border-slate-950/30'
                    : item.badgeColor
                }`}
              >
                {item.badge}
              </span>
            )}
          </Link>
        )
      })}
    </div>
  )
}
