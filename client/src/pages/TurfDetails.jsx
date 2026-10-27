import { useState, useEffect } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const SPORT_ICONS = {
  Football: '⚽', Cricket: '🏏', Basketball: '🏀',
  Badminton: '🏸', Tennis: '🎾', Volleyball: '🏐', Kabaddi: '🤼',
}

function Badge({ children, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${className}`}>
      {children}
    </span>
  )
}

function InfoRow({ icon, label, value }) {
  if (!value) return null
  return (
    <div className="flex items-start gap-3 py-3 border-b border-slate-800/60 last:border-0">
      <span className="text-xl flex-shrink-0">{icon}</span>
      <div>
        <p className="text-xs text-slate-500 uppercase tracking-wide mb-0.5">{label}</p>
        <p className="text-slate-200 text-sm">{value}</p>
      </div>
    </div>
  )
}

function ImageGallery({ images, turfName }) {
  const [active, setActive] = useState(0)
  const [imgError, setImgError] = useState({})

  if (!images || images.length === 0) {
    return (
      <div className="h-72 sm:h-96 bg-[#0f1724] border border-slate-800/60 rounded-2xl flex flex-col items-center justify-center text-slate-600">
        <span className="text-7xl mb-3">🏟️</span>
        <span className="text-sm">No images available</span>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {/* Main image */}
      <div className="relative h-72 sm:h-96 bg-[#0f1724] border border-slate-800/60 rounded-2xl overflow-hidden">
        {!imgError[active] ? (
          <img
            src={images[active].image_url}
            alt={images[active].caption || turfName}
            className="w-full h-full object-cover"
            onError={() => setImgError(prev => ({ ...prev, [active]: true }))}
          />
        ) : (
          <div className="flex flex-col items-center justify-center h-full text-slate-600">
            <span className="text-6xl mb-2">🏟️</span>
            <span className="text-xs">Image unavailable</span>
          </div>
        )}
        {images[active].caption && (
          <div className="absolute bottom-3 left-3 right-3 bg-[#080c14]/80 backdrop-blur-sm text-slate-300 text-xs px-3 py-1.5 rounded-lg">
            {images[active].caption}
          </div>
        )}
        {/* Image counter */}
        <div className="absolute top-3 right-3 bg-[#080c14]/80 backdrop-blur-sm text-slate-400 text-xs px-2.5 py-1 rounded-lg">
          {active + 1} / {images.length}
        </div>
      </div>

      {/* Thumbnails */}
      {images.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {images.map((img, i) => (
            <button
              key={img.id}
              onClick={() => setActive(i)}
              className={`flex-shrink-0 w-16 h-16 rounded-xl overflow-hidden border-2 transition-all ${
                i === active ? 'border-emerald-500' : 'border-slate-700/50 hover:border-slate-500'
              }`}
            >
              {!imgError[i] ? (
                <img
                  src={img.image_url}
                  alt={`Thumbnail ${i + 1}`}
                  className="w-full h-full object-cover"
                  onError={() => setImgError(prev => ({ ...prev, [i]: true }))}
                />
              ) : (
                <div className="w-full h-full bg-slate-800 flex items-center justify-center text-slate-600 text-xl">
                  🏟️
                </div>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function MapPlaceholder({ turf }) {
  const hasCoords = turf.latitude && turf.longitude &&
    !isNaN(Number(turf.latitude)) && !isNaN(Number(turf.longitude))

  const lat = Number(turf.latitude)
  const lng = Number(turf.longitude)

  return (
    <div className="bg-[#0f1724] border border-slate-800/60 rounded-2xl overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-800/60 flex items-center gap-2">
        <span className="text-emerald-400">🗺️</span>
        <span className="text-sm font-semibold text-slate-200">Location</span>
        {hasCoords && (
          <a
            href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}&zoom=16`}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto text-xs text-emerald-400 hover:text-emerald-300 underline"
          >
            Open in Map ↗
          </a>
        )}
      </div>

      {hasCoords ? (
        <div className="relative">
          <iframe
            title={`Map for ${turf.name}`}
            className="w-full h-56"
            src={`https://www.openstreetmap.org/export/embed.html?bbox=${lng - 0.01},${lat - 0.01},${lng + 0.01},${lat + 0.01}&layer=mapnik&marker=${lat},${lng}`}
            style={{ border: 0, filter: 'invert(0.9) hue-rotate(180deg) brightness(0.85)' }}
            loading="lazy"
          />
          <div className="absolute bottom-3 right-3 bg-[#080c14]/80 backdrop-blur-sm rounded-lg px-2 py-1 text-xs text-slate-400">
            📍 {lat.toFixed(5)}, {lng.toFixed(5)}
          </div>
        </div>
      ) : (
        <div className="h-48 flex flex-col items-center justify-center text-slate-600 text-sm gap-2">
          <span className="text-4xl">📍</span>
          <span>Map location not available</span>
        </div>
      )}

      <div className="px-4 py-3">
        <p className="text-slate-400 text-sm">
          {[turf.address, turf.city, turf.state, turf.pincode].filter(Boolean).join(', ')}
        </p>
      </div>
    </div>
  )
}

export default function TurfDetails() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()

  const [turf, setTurf] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    async function fetchTurf() {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch(`/api/turfs/${id}`)
        if (res.status === 404) {
          setError('Turf not found or not yet approved.')
          return
        }
        if (!res.ok) throw new Error('Failed to load turf details.')
        const data = await res.json()
        setTurf(data.turf)
      } catch (err) {
        setError(err.message || 'Something went wrong.')
      } finally {
        setLoading(false)
      }
    }
    fetchTurf()
  }, [id])

  if (loading) {
    return (
      <div className="animate-pulse space-y-6">
        <div className="h-8 bg-slate-800 rounded-xl w-1/3" />
        <div className="h-96 bg-slate-800/60 rounded-2xl" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <div className="h-6 bg-slate-800 rounded-lg w-2/3" />
            <div className="h-4 bg-slate-800/70 rounded-lg w-full" />
            <div className="h-4 bg-slate-800/70 rounded-lg w-4/5" />
          </div>
          <div className="h-48 bg-slate-800/40 rounded-2xl" />
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="text-center py-24">
        <div className="text-6xl mb-4">🏟️</div>
        <h2 className="text-2xl font-bold text-slate-300 mb-2">Turf Not Found</h2>
        <p className="text-slate-500 mb-8 text-sm">{error}</p>
        <Link
          to="/turfs"
          className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold px-6 py-2.5 rounded-xl text-sm transition-colors"
        >
          ← Back to Turfs
        </Link>
      </div>
    )
  }

  if (!turf) return null

  const sports = turf.sports_supported
    ? turf.sports_supported.split(',').map(s => s.trim()).filter(Boolean)
    : []
  const amenities = turf.amenities
    ? turf.amenities.split(',').map(a => a.trim()).filter(Boolean)
    : []

  const isOwner = user && (user.role === 'admin' || (user.role === 'owner'))
  const isPending = turf.approval_status !== 'approved'

  return (
    <div>
      {/* Breadcrumb */}
      <nav className="flex items-center gap-2 text-sm text-slate-500 mb-6">
        <Link to="/" className="hover:text-slate-300 transition-colors">Home</Link>
        <span>›</span>
        <Link to="/turfs" className="hover:text-slate-300 transition-colors">Turfs</Link>
        <span>›</span>
        <span className="text-slate-300 truncate max-w-xs">{turf.name}</span>
      </nav>

      {/* Pending banner */}
      {isPending && (
        <div className="bg-amber-500/10 border border-amber-500/30 text-amber-400 rounded-xl px-5 py-3 mb-6 text-sm flex items-center gap-2">
          ⏳ This turf is <strong>pending approval</strong> and is not yet publicly visible.
        </div>
      )}

      {/* Image Gallery */}
      <div className="mb-8">
        <ImageGallery images={turf.images || []} turfName={turf.name} />
      </div>

      {/* Content grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left: Main info */}
        <div className="lg:col-span-2 space-y-6">
          {/* Header */}
          <div>
            <div className="flex flex-wrap items-start gap-3 mb-3">
              <h1 id="turf-name-heading" className="text-2xl sm:text-3xl font-extrabold text-slate-100 leading-tight">
                {turf.name}
              </h1>
              {turf.approval_status === 'approved' && (
                <Badge className="bg-emerald-500/10 border-emerald-500/30 text-emerald-400 mt-1">✓ Approved</Badge>
              )}
              {turf.approval_status === 'pending' && (
                <Badge className="bg-amber-500/10 border-amber-500/30 text-amber-400 mt-1">⏳ Pending</Badge>
              )}
              {turf.approval_status === 'rejected' && (
                <Badge className="bg-red-500/10 border-red-500/30 text-red-400 mt-1">✕ Rejected</Badge>
              )}
            </div>
            <p className="text-slate-400 text-sm flex items-center gap-1.5 mb-2">
              <span className="text-emerald-500">📍</span>
              {[turf.address, turf.city, turf.state].filter(Boolean).join(', ')}
            </p>
            {turf.owner?.business_name && (
              <p className="text-slate-500 text-sm">
                🏢 Managed by <span className="text-slate-300">{turf.owner.business_name}</span>
              </p>
            )}
          </div>

          {/* Price & Hours */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <div className="bg-[#0f1724] border border-slate-800/60 rounded-xl p-4 text-center">
              <div className="text-2xl font-extrabold text-emerald-400">
                ₹{Number(turf.price_per_hour).toLocaleString('en-IN')}
              </div>
              <div className="text-xs text-slate-500 mt-1">per hour</div>
            </div>
            <div className="bg-[#0f1724] border border-slate-800/60 rounded-xl p-4 text-center">
              <div className="text-lg font-bold text-slate-200">
                {turf.opening_time?.slice(0, 5) || '—'} – {turf.closing_time?.slice(0, 5) || '—'}
              </div>
              <div className="text-xs text-slate-500 mt-1">operating hours</div>
            </div>
            <div className="bg-[#0f1724] border border-slate-800/60 rounded-xl p-4 text-center">
              <div className="text-lg font-bold text-slate-200">{turf.slot_duration_minutes || 60} min</div>
              <div className="text-xs text-slate-500 mt-1">per slot</div>
            </div>
          </div>

          {/* Sports */}
          {sports.length > 0 && (
            <div className="bg-[#0f1724] border border-slate-800/60 rounded-2xl p-5">
              <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wide mb-3">Sports Available</h2>
              <div className="flex flex-wrap gap-2">
                {sports.map(s => (
                  <span
                    key={s}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-sm font-medium"
                  >
                    <span>{SPORT_ICONS[s] || '🎯'}</span> {s}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Description */}
          {turf.description && (
            <div className="bg-[#0f1724] border border-slate-800/60 rounded-2xl p-5">
              <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wide mb-3">About This Turf</h2>
              <p className="text-slate-300 text-sm leading-relaxed whitespace-pre-line">{turf.description}</p>
            </div>
          )}

          {/* Amenities */}
          {amenities.length > 0 && (
            <div className="bg-[#0f1724] border border-slate-800/60 rounded-2xl p-5">
              <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wide mb-3">Amenities</h2>
              <div className="grid grid-cols-2 gap-2">
                {amenities.map(a => (
                  <div key={a} className="flex items-center gap-2 text-sm text-slate-300">
                    <span className="text-emerald-500">✓</span> {a}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Rules */}
          {turf.rules && (
            <div className="bg-[#0f1724] border border-slate-800/60 rounded-2xl p-5">
              <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wide mb-3">Ground Rules</h2>
              <p className="text-slate-300 text-sm leading-relaxed whitespace-pre-line">{turf.rules}</p>
            </div>
          )}
        </div>

        {/* Right: Sidebar */}
        <div className="space-y-5">
          {/* Booking CTA */}
          <div className="bg-[#0f1724] border border-emerald-500/20 rounded-2xl p-5 sticky top-24">
            <div className="text-center mb-5">
              <div className="text-3xl font-extrabold text-emerald-400 mb-1">
                ₹{Number(turf.price_per_hour).toLocaleString('en-IN')}
              </div>
              <div className="text-xs text-slate-500">per hour · {turf.slot_duration_minutes || 60}-min slots</div>
            </div>

            {turf.approval_status === 'approved' ? (
              user ? (
                <button
                  id="book-now-btn"
                  className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold py-3 rounded-xl text-sm transition-all hover:shadow-[0_0_20px_rgba(16,185,129,0.35)] active:scale-95"
                  onClick={() => alert('Booking system coming soon! 🚀')}
                >
                  Book a Slot →
                </button>
              ) : (
                <Link
                  id="login-to-book-btn"
                  to={`/login?redirect=/turfs/${turf.id}`}
                  className="block w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold py-3 rounded-xl text-sm transition-colors text-center"
                >
                  Login to Book →
                </Link>
              )
            ) : (
              <div className="bg-amber-500/10 border border-amber-500/30 text-amber-400 rounded-xl py-3 text-center text-sm">
                ⏳ Awaiting Approval
              </div>
            )}

            {/* Info rows */}
            <div className="mt-4 pt-4 border-t border-slate-800/60">
              <InfoRow icon="🕐" label="Hours" value={`${turf.opening_time?.slice(0, 5) || '—'} – ${turf.closing_time?.slice(0, 5) || '—'}`} />
              <InfoRow icon="⏱️" label="Slot Duration" value={`${turf.slot_duration_minutes || 60} minutes`} />
              {turf.owner?.contact_name && (
                <InfoRow icon="👤" label="Contact" value={turf.owner.contact_name} />
              )}
              {turf.owner?.phone && (
                <InfoRow icon="📞" label="Phone" value={turf.owner.phone} />
              )}
            </div>

            {/* Owner edit link */}
            {isOwner && (
              <div className="mt-4 pt-4 border-t border-slate-800/60">
                <p className="text-xs text-slate-500 mb-2">Owner actions</p>
                <button
                  className="w-full text-sm border border-slate-700/60 text-slate-400 hover:text-slate-200 hover:border-slate-500 py-2 rounded-xl transition-colors"
                  onClick={() => navigate(`/owner/turfs/${turf.id}/edit`)}
                >
                  ✏️ Edit This Turf
                </button>
              </div>
            )}
          </div>

          {/* Map */}
          <MapPlaceholder turf={turf} />
        </div>
      </div>
    </div>
  )
}
