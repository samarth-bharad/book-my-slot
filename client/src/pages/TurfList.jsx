import { useState, useEffect, useCallback } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

const SPORTS = ['All', 'Football', 'Cricket', 'Basketball', 'Badminton', 'Tennis', 'Volleyball', 'Kabaddi']

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest First' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
  { value: 'name_asc', label: 'Name: A–Z' },
]

const SPORT_ICONS = {
  Football: '⚽', Cricket: '🏏', Basketball: '🏀',
  Badminton: '🏸', Tennis: '🎾', Volleyball: '🏐', Kabaddi: '🤼',
}

function SportBadge({ sport }) {
  const trimmed = sport.trim()
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-medium">
      <span>{SPORT_ICONS[trimmed] || '🎯'}</span>
      {trimmed}
    </span>
  )
}

function TurfCard({ turf }) {
  const sports = turf.sports_supported
    ? turf.sports_supported.split(',').map(s => s.trim()).filter(Boolean)
    : []
  const [imgError, setImgError] = useState(false)

  return (
    <Link
      to={`/turfs/${turf.id}`}
      id={`turf-card-${turf.id}`}
      className="group block bg-[#0f1724] border border-slate-800/80 rounded-2xl overflow-hidden hover:border-emerald-500/40 hover:shadow-[0_0_30px_rgba(16,185,129,0.08)] transition-all duration-300 hover:-translate-y-1"
    >
      <div className="relative h-48 bg-slate-900/60 overflow-hidden">
        {turf.cover_image && !imgError ? (
          <img
            src={turf.cover_image}
            alt={turf.name}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            onError={() => setImgError(true)}
          />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-600">
            <span className="text-5xl mb-2">🏟️</span>
            <span className="text-xs">No image yet</span>
          </div>
        )}
        <div className="absolute top-3 right-3 bg-[#080c14]/90 backdrop-blur-sm border border-emerald-500/30 text-emerald-400 text-sm font-bold px-3 py-1 rounded-xl">
          ₹{Number(turf.price_per_hour).toLocaleString('en-IN')}<span className="text-xs font-normal text-slate-400">/hr</span>
        </div>
      </div>

      <div className="p-5">
        <h3 className="font-bold text-slate-100 text-lg leading-snug mb-1 group-hover:text-emerald-400 transition-colors line-clamp-1">
          {turf.name}
        </h3>
        <p className="text-slate-400 text-sm mb-3 flex items-center gap-1.5">
          <span className="text-emerald-500">📍</span>
          <span className="truncate">{turf.address ? `${turf.address}, ` : ''}{turf.city}</span>
        </p>
        <div className="flex flex-wrap gap-1.5 mb-4">
          {sports.slice(0, 3).map(s => <SportBadge key={s} sport={s} />)}
          {sports.length > 3 && (
            <span className="text-xs text-slate-500 flex items-center">+{sports.length - 3} more</span>
          )}
        </div>
        <div className="flex items-center justify-between pt-3 border-t border-slate-800/60">
          <span className="text-xs text-slate-500">
            🕐 {turf.opening_time?.slice(0, 5) || '06:00'} – {turf.closing_time?.slice(0, 5) || '23:00'}
          </span>
          <span className="text-emerald-400 text-sm font-semibold flex items-center gap-1 group-hover:gap-2 transition-all">
            View Slots <span>→</span>
          </span>
        </div>
      </div>
    </Link>
  )
}

function SkeletonCard() {
  return (
    <div className="bg-[#0f1724] border border-slate-800/60 rounded-2xl overflow-hidden animate-pulse">
      <div className="h-48 bg-slate-800/60" />
      <div className="p-5 space-y-3">
        <div className="h-5 bg-slate-800 rounded-lg w-3/4" />
        <div className="h-4 bg-slate-800/70 rounded-lg w-1/2" />
        <div className="flex gap-2">
          <div className="h-5 bg-slate-800/60 rounded-full w-20" />
          <div className="h-5 bg-slate-800/60 rounded-full w-24" />
        </div>
        <div className="h-px bg-slate-800/60" />
        <div className="h-4 bg-slate-800/40 rounded-lg w-full" />
      </div>
    </div>
  )
}

export default function TurfList() {
  const [searchParams, setSearchParams] = useSearchParams()

  const [search, setSearch] = useState(searchParams.get('search') || '')
  const [city, setCity] = useState(searchParams.get('city') || '')
  const [sport, setSport] = useState(searchParams.get('sport') || 'All')
  const [minPrice, setMinPrice] = useState(searchParams.get('minPrice') || '')
  const [maxPrice, setMaxPrice] = useState(searchParams.get('maxPrice') || '')
  const [sort, setSort] = useState(searchParams.get('sort') || 'newest')

  const [turfs, setTurfs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const fetchTurfs = useCallback(async (overrides = {}) => {
    setLoading(true)
    setError(null)
    try {
      const s = overrides.search !== undefined ? overrides.search : search
      const c = overrides.city !== undefined ? overrides.city : city
      const sp = overrides.sport !== undefined ? overrides.sport : sport
      const mn = overrides.minPrice !== undefined ? overrides.minPrice : minPrice
      const mx = overrides.maxPrice !== undefined ? overrides.maxPrice : maxPrice
      const sr = overrides.sort !== undefined ? overrides.sort : sort

      const params = new URLSearchParams()
      if (s.trim()) params.set('search', s.trim())
      if (c.trim()) params.set('city', c.trim())
      if (sp && sp !== 'All') params.set('sport', sp)
      if (mn) params.set('minPrice', mn)
      if (mx) params.set('maxPrice', mx)
      if (sr && sr !== 'newest') params.set('sort', sr)

      setSearchParams(params, { replace: true })

      const res = await fetch(`/api/turfs?${params.toString()}`)
      if (!res.ok) throw new Error('Failed to load turfs.')
      const data = await res.json()
      setTurfs(data.turfs || [])
    } catch (err) {
      setError(err.message || 'Something went wrong.')
    } finally {
      setLoading(false)
    }
  }, [search, city, sport, minPrice, maxPrice, sort, setSearchParams])

  // Initial load
  useEffect(() => { fetchTurfs() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Re-fetch when sport or sort changes (pill / dropdown selections are immediate)
  const handleSportChange = (s) => {
    setSport(s)
    fetchTurfs({ sport: s })
  }
  const handleSortChange = (s) => {
    setSort(s)
    fetchTurfs({ sort: s })
  }

  const handleSearchSubmit = (e) => {
    e.preventDefault()
    fetchTurfs()
  }

  const clearFilters = () => {
    setSearch(''); setCity(''); setSport('All')
    setMinPrice(''); setMaxPrice(''); setSort('newest')
    setSearchParams({}, { replace: true })
    fetchTurfs({ search: '', city: '', sport: 'All', minPrice: '', maxPrice: '', sort: 'newest' })
  }

  const hasActiveFilters = search || city || sport !== 'All' || minPrice || maxPrice || sort !== 'newest'

  return (
    <div>
      {/* Page header */}
      <div className="mb-8">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-100 mb-2">
          Explore <span className="text-emerald-400">Turfs</span>
        </h1>
        <p className="text-slate-400 text-base">Find and book premium sports turfs near you.</p>
      </div>

      {/* Filters */}
      <form
        onSubmit={handleSearchSubmit}
        className="bg-[#0f1724] border border-slate-800/60 rounded-2xl p-5 mb-8 space-y-4"
      >
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            id="turf-search-input"
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="🔍  Search turf name, location…"
            className="flex-1 bg-slate-900/60 border border-slate-700/60 text-slate-100 placeholder-slate-500 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-emerald-500/60 focus:ring-1 focus:ring-emerald-500/30 transition"
          />
          <input
            id="turf-city-input"
            type="text"
            value={city}
            onChange={e => setCity(e.target.value)}
            placeholder="📍  City (e.g. Pune)"
            className="sm:w-48 bg-slate-900/60 border border-slate-700/60 text-slate-100 placeholder-slate-500 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-emerald-500/60 focus:ring-1 focus:ring-emerald-500/30 transition"
          />
          <button
            id="turf-search-btn"
            type="submit"
            className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold px-6 py-2.5 rounded-xl text-sm transition-colors"
          >
            Search
          </button>
        </div>

        {/* Sport pills */}
        <div className="flex flex-wrap gap-2">
          {SPORTS.map(s => (
            <button
              key={s}
              type="button"
              id={`sport-filter-${s.toLowerCase()}`}
              onClick={() => handleSportChange(s)}
              className={`px-3 py-1 rounded-full text-xs font-semibold border transition-all ${
                sport === s
                  ? 'bg-emerald-500 border-emerald-500 text-slate-950'
                  : 'bg-slate-800/60 border-slate-700/50 text-slate-400 hover:border-emerald-500/40 hover:text-emerald-400'
              }`}
            >
              {SPORT_ICONS[s] || ''} {s}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-3 items-center pt-1">
          <div className="flex items-center gap-2">
            <span className="text-slate-500 text-xs">₹</span>
            <input
              id="min-price-input"
              type="number"
              min="0"
              value={minPrice}
              onChange={e => setMinPrice(e.target.value)}
              placeholder="Min price"
              className="w-28 bg-slate-900/60 border border-slate-700/60 text-slate-100 placeholder-slate-500 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-emerald-500/60 transition"
            />
            <span className="text-slate-600">–</span>
            <input
              id="max-price-input"
              type="number"
              min="0"
              value={maxPrice}
              onChange={e => setMaxPrice(e.target.value)}
              placeholder="Max price"
              className="w-28 bg-slate-900/60 border border-slate-700/60 text-slate-100 placeholder-slate-500 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-emerald-500/60 transition"
            />
          </div>

          <select
            id="sort-select"
            value={sort}
            onChange={e => handleSortChange(e.target.value)}
            className="bg-slate-900/60 border border-slate-700/60 text-slate-300 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-emerald-500/60 transition cursor-pointer"
          >
            {SORT_OPTIONS.map(o => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              id="clear-filters-btn"
              onClick={clearFilters}
              className="text-xs text-slate-500 hover:text-red-400 transition-colors px-2 py-1.5 rounded-lg border border-slate-700/50 hover:border-red-500/30"
            >
              ✕ Clear filters
            </button>
          )}
        </div>
      </form>

      {/* Error */}
      {error && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-400 rounded-xl px-5 py-4 mb-6 text-sm">
          ⚠️ {error}
          <button onClick={() => fetchTurfs()} className="ml-3 underline hover:text-red-300">Retry</button>
        </div>
      )}

      {/* Results */}
      {!error && (
        <>
          {!loading && (
            <p className="text-sm text-slate-500 mb-5">
              {turfs.length === 0
                ? 'No turfs found matching your criteria.'
                : `Showing ${turfs.length} turf${turfs.length !== 1 ? 's' : ''}`}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {loading
              ? Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)
              : turfs.map(t => <TurfCard key={t.id} turf={t} />)}
          </div>

          {!loading && turfs.length === 0 && (
            <div className="text-center py-20">
              <div className="text-6xl mb-4">🏟️</div>
              <h3 className="text-xl font-bold text-slate-300 mb-2">No turfs found</h3>
              <p className="text-slate-500 mb-6 text-sm max-w-sm mx-auto">
                Try adjusting your filters or searching for a different city or sport.
              </p>
              <button
                onClick={clearFilters}
                className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 px-6 py-2.5 rounded-xl text-sm font-semibold hover:bg-emerald-500/20 transition"
              >
                Clear all filters
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
