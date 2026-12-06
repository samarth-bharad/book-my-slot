import { Link, useLocation } from 'react-router-dom'
import { LayoutDashboard, Users, Trophy } from 'lucide-react'

export default function AdminNav({ pendingOwners = 0, pendingTurfs = 0 }) {
  const location = useLocation()
  const path = location.pathname

  const navItems = [
    {
      to: '/admin',
      label: 'Overview',
      icon: LayoutDashboard,
      active: path === '/admin',
      badge: null,
    },
    {
      to: '/admin/owners',
      label: 'Owner Approvals',
      icon: Users,
      active: path === '/admin/owners',
      badge: pendingOwners > 0 ? pendingOwners : null,
      badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
    },
    {
      to: '/admin/turfs',
      label: 'Turf Approvals',
      icon: Trophy,
      active: path === '/admin/turfs',
      badge: pendingTurfs > 0 ? pendingTurfs : null,
      badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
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
            {item.badge !== null && (
              <span
                className={`ml-1 px-1.5 py-0.2 rounded-full text-[11px] font-bold border ${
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
