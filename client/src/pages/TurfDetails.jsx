import { useState, useEffect, useCallback } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import {
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sparkles,
  MapPin,
  ArrowRight,
  ShieldAlert,
} from 'lucide-react'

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
  const { user, token } = useAuth()

  const [turf, setTurf] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  // Booking states
  const getTodayString = () => {
    const d = new Date()
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
  }

  const formatDuration = (mins) => {
    if (!mins) return '0 mins'
    const hrs = Math.floor(mins / 60)
    const rem = mins % 60
    if (hrs > 0 && rem > 0) return `${hrs} hr${hrs > 1 ? 's' : ''} ${rem} mins`
    if (hrs > 0) return `${hrs} hour${hrs > 1 ? 's' : ''}`
    return `${rem} minutes`
  }

  const todayStr = getTodayString()
  const [selectedDate, setSelectedDate] = useState(todayStr)
  const [slots, setSlots] = useState([])
  const [loadingSlots, setLoadingSlots] = useState(false)
  const [slotsError, setSlotsError] = useState(null)
  const [rangeIndices, setRangeIndices] = useState(null) // { startIdx, endIdx }
  const [selectionHint, setSelectionHint] = useState(null)
  const [isBooking, setIsBooking] = useState(false)
  const [bookingError, setBookingError] = useState(null)
  const [bookedSuccess, setBookedSuccess] = useState(null)

  // Resend verification inline state for unverified customers
  const [resendingEmail, setResendingEmail] = useState(false)
  const [resendFeedback, setResendFeedback] = useState(null)

  const selectedSlots = rangeIndices
    ? slots.slice(rangeIndices.startIdx, rangeIndices.endIdx + 1)
    : []
  const firstSlot = selectedSlots[0] || null
  const lastSlot = selectedSlots[selectedSlots.length - 1] || null
  const totalDurationMinutes = selectedSlots.reduce(
    (sum, s) => sum + (Number(s.duration_minutes) || 60),
    0
  )
  const totalAmount = Number(
    selectedSlots.reduce((sum, s) => sum + (Number(s.price) || 0), 0).toFixed(2)
  )

  const fetchSlots = useCallback(async (date) => {
    if (!id || !date) return
    setLoadingSlots(true)
    setSlotsError(null)
    setRangeIndices(null)
    setSelectionHint(null)
    setBookingError(null)
    try {
      const res = await fetch(`/api/turfs/${id}/slots?date=${date}`)
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json.message || 'Failed to load slots.')
      }
      setSlots(json.slots || [])
    } catch (err) {
      setSlotsError(err.message || 'Unable to fetch time slots.')
      setSlots([])
    } finally {
      setLoadingSlots(false)
    }
  }, [id])

  useEffect(() => {
    if (turf && turf.approval_status === 'approved') {
      fetchSlots(selectedDate)
    }
  }, [fetchSlots, selectedDate, turf])

  const handleSlotClick = (idx) => {
    const clicked = slots[idx]
    if (!clicked || !clicked.is_available) return
    setBookingError(null)
    setSelectionHint(null)

    if (!rangeIndices) {
      setRangeIndices({ startIdx: idx, endIdx: idx })
      return
    }

    const { startIdx, endIdx } = rangeIndices

    // Clicking the single selected slot deselects it
    if (startIdx === idx && endIdx === idx) {
      setRangeIndices(null)
      return
    }

    // Shrinking from either end of a multi-slot range
    if (idx === endIdx && endIdx > startIdx) {
      setRangeIndices({ startIdx, endIdx: endIdx - 1 })
      return
    }
    if (idx === startIdx && endIdx > startIdx) {
      setRangeIndices({ startIdx: startIdx + 1, endIdx })
      return
    }

    // Attempt to span continuously between anchor (startIdx) and clicked idx
    const low = Math.min(startIdx, idx)
    const high = Math.max(startIdx, idx)
    const span = slots.slice(low, high + 1)
    const hasBlockedInBetween = span.some((s) => !s.is_available)

    if (hasBlockedInBetween) {
      setSelectionHint(
        'Cannot combine disconnected slots across a booked or unavailable gap. Started new selection from this slot.'
      )
      setRangeIndices({ startIdx: idx, endIdx: idx })
      return
    }

    setRangeIndices({ startIdx: low, endIdx: high })
  }

  const handleResendVerification = async () => {
    if (!token) return
    setResendingEmail(true)
    setResendFeedback(null)
    try {
      const res = await fetch('/api/auth/resend-verification', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({}),
      })
      const json = await res.json()
      setResendFeedback({
        type: res.ok ? 'success' : 'error',
        text: json.message || 'Verification email status updated.',
      })
    } catch {
      setResendFeedback({ type: 'error', text: 'Failed to send verification email.' })
    } finally {
      setResendingEmail(false)
    }
  }

  const handleBookSlot = async () => {
  if (!firstSlot || !lastSlot) return

  if (!user || !token) {
    navigate(`/login?redirect=/turfs/${id}`)
    return
  }

  if (user.role !== 'customer') {
    setBookingError('Only customer accounts can book slots.')
    return
  }

  if (!user.email_verified) {
    setBookingError('Please verify your email address before booking.')
    return
  }

  setIsBooking(true)
  setBookingError(null)

  try {
    // Step 1: Create pending booking
    const bookingRes = await fetch('/api/bookings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        turf_id: Number(id),
        date: selectedDate,
        start_time: firstSlot.start_time,
        end_time: lastSlot.end_time,
        slot_times: selectedSlots.map((s) => s.start_time),
      }),
    })

    const bookingData = await bookingRes.json()

    if (!bookingRes.ok) {
      throw new Error(bookingData.message || 'Booking creation failed.')
    }

    const booking = bookingData.booking

    // Step 2: Create Razorpay order
    const orderRes = await fetch(
      `/api/payments/create-order/${booking.id}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    )

    const orderData = await orderRes.json()

    if (!orderRes.ok) {
      throw new Error(orderData.message || 'Payment order creation failed.')
    }

    // Step 3: Load Razorpay Checkout script
    const loadRazorpay = () =>
      new Promise((resolve) => {
        const script = document.createElement('script')
        script.src = 'https://checkout.razorpay.com/v1/checkout.js'
        script.onload = () => resolve(true)
        script.onerror = () => resolve(false)
        document.body.appendChild(script)
      })

    const loaded = await loadRazorpay()

    if (!loaded) {
      throw new Error('Unable to load Razorpay Checkout.')
    }

    // Step 4: Open Razorpay Checkout
    const options = {
      key: orderData.key_id,
      amount: orderData.order.amount,
      currency: orderData.order.currency,
      name: 'Book My Slot',
      description: `Booking ${booking.booking_code}`,
      order_id: orderData.order.id,

      prefill: {
        name: user.full_name,
        email: user.email,
        contact: user.phone || '',
      },

      theme: {
        color: '#10b981',
      },

      handler: async function (response) {
        try {
          // Step 5: Verify payment on backend
          const verifyRes = await fetch('/api/payments/verify', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              booking_id: booking.id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            }),
          })

          const verifyData = await verifyRes.json()

          if (!verifyRes.ok) {
            throw new Error(verifyData.message || 'Payment verification failed.')
          }

          setBookedSuccess({
            ...booking,
            booking_status: 'confirmed',
          })

          fetchSlots(selectedDate)
        } catch (error) {
          setBookingError(error.message)
        }
      },

      modal: {
        ondismiss: function () {
          setBookingError(
            'Payment was not completed. Your temporary booking hold will expire automatically.'
          )
          fetchSlots(selectedDate)
        },
      },
    }

    const razorpay = new window.Razorpay(options)
    razorpay.open()

  } catch (error) {
    setBookingError(error.message || 'Something went wrong.')
    fetchSlots(selectedDate)
  } finally {
    setIsBooking(false)
  }
}

  useEffect(() => {
    async function fetchTurf() {
      setLoading(true)
      setError(null)
      try {
        const headers = token ? { Authorization: `Bearer ${token}` } : {}
        const res = await fetch(`/api/turfs/${id}`, { headers })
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
  }, [id, token])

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
          {/* Booking CTA / Slot Reservation System */}
          <div className="bg-[#0f1724] border border-emerald-500/20 rounded-2xl p-5 sticky top-24 space-y-5">
            <div className="text-center pb-4 border-b border-slate-800/60">
              <div className="text-3xl font-extrabold text-emerald-400 mb-1">
                ₹{Number(turf.price_per_hour).toLocaleString('en-IN')}
              </div>
              <div className="text-xs text-slate-500">
                per hour · {turf.slot_duration_minutes || 60}-min slots
              </div>
            </div>

            {turf.approval_status === 'approved' ? (
              <div className="space-y-4">
                {/* 1. Date Selection */}
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Select Booking Date</span>
                  </label>
                  <input
                    type="date"
                    id="booking-date-picker"
                    min={todayStr}
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                  />
                </div>

                {/* 2. Continuous Multi-Slot Selection */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Select Time Range</span>
                    </label>
                    <div className="flex items-center gap-2">
                      {rangeIndices && (
                        <button
                          type="button"
                          onClick={() => {
                            setRangeIndices(null)
                            setSelectionHint(null)
                          }}
                          className="text-[11px] text-emerald-400 hover:text-emerald-300 underline cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                      <span className="text-[11px] text-slate-400">
                        {slots.filter((s) => s.is_available).length} open
                      </span>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500 mb-2">
                    Click a start slot, then click an end slot to reserve multiple consecutive hours.
                  </p>

                  {loadingSlots ? (
                    <div className="grid grid-cols-2 gap-2">
                      {[1, 2, 3, 4].map((i) => (
                        <div
                          key={i}
                          className="h-11 rounded-xl bg-slate-900/80 animate-pulse border border-slate-800"
                        ></div>
                      ))}
                    </div>
                  ) : slotsError ? (
                    <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-300 flex items-center justify-between">
                      <span>{slotsError}</span>
                      <button
                        onClick={() => fetchSlots(selectedDate)}
                        className="underline hover:text-white"
                      >
                        Retry
                      </button>
                    </div>
                  ) : slots.length === 0 ? (
                    <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 text-center text-xs text-slate-400">
                      No slots available for the selected date.
                    </div>
                  ) : (
                    <>
                      {slots.every((s) => !s.is_available) && (
                        <div className="mb-2 p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 text-center text-[11px] text-slate-400">
                          All time slots for {selectedDate} are unavailable or already booked.
                        </div>
                      )}
                      <div className="grid grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                        {slots.map((slot, idx) => {
                          const isSelected =
                            rangeIndices !== null &&
                            idx >= rangeIndices.startIdx &&
                            idx <= rangeIndices.endIdx

                          if (!slot.is_available) {
                            return (
                              <div
                                key={idx}
                                className="px-2.5 py-2 rounded-xl bg-slate-950/60 border border-slate-800/60 text-slate-600 text-xs flex flex-col justify-center items-center cursor-not-allowed select-none opacity-60"
                                title={
                                  slot.status === 'booked'
                                    ? 'Already booked'
                                    : slot.status === 'past'
                                    ? 'Time slot has passed'
                                    : 'Slot temporarily on hold'
                                }
                              >
                                <span className="line-through text-[11px]">
                                  {slot.start_time_formatted}
                                </span>
                                <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                                  {slot.status === 'booked'
                                    ? 'Booked'
                                    : slot.status === 'past'
                                    ? 'Past'
                                    : 'On Hold'}
                                </span>
                              </div>
                            )
                          }

                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => handleSlotClick(idx)}
                              className={`px-2.5 py-2 rounded-xl text-xs font-semibold flex flex-col justify-center items-center transition-all cursor-pointer border ${
                                isSelected
                                  ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-md shadow-emerald-500/25 scale-[1.02]'
                                  : 'bg-slate-900 border-slate-800 text-slate-200 hover:border-emerald-500/40 hover:text-white'
                              }`}
                            >
                              <span className="text-xs">
                                {slot.start_time_formatted}
                              </span>
                              <span
                                className={`text-[10px] ${
                                  isSelected ? 'text-slate-900' : 'text-slate-400'
                                }`}
                              >
                                to {slot.end_time_formatted}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </>
                  )}
                </div>

                {selectionHint && (
                  <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-300">
                    {selectionHint}
                  </div>
                )}

                {/* 3. Booking Calculation Summary */}
                {firstSlot && lastSlot && (
                  <div className="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>Start – End Time</span>
                      <span className="text-slate-200 font-semibold">
                        {firstSlot.start_time_formatted} – {lastSlot.end_time_formatted}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>Total Duration</span>
                      <span className="text-slate-200 font-medium">
                        {formatDuration(totalDurationMinutes)} ({selectedSlots.length}{' '}
                        {selectedSlots.length === 1 ? 'slot' : 'slots'})
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>Rate</span>
                      <span className="text-slate-300">
                        ₹{Number(turf.price_per_hour).toLocaleString('en-IN')}/hr
                      </span>
                    </div>
                    <div className="pt-2 border-t border-slate-800 flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-300">
                        Total Amount
                      </span>
                      <span className="text-base font-extrabold text-emerald-400">
                        ₹{totalAmount.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                )}

                {/* Unverified Customer Email Notice */}
                {user?.role === 'customer' && !user?.email_verified && (
                  <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 space-y-2 text-xs text-amber-200">
                    <div className="font-bold text-amber-300">
                      Email Verification Required
                    </div>
                    <p className="text-amber-200/90 leading-relaxed">
                      Please verify <strong>{user.email}</strong> before creating a booking.
                    </p>
                    {resendFeedback && (
                      <p
                        className={`text-[11px] font-medium ${
                          resendFeedback.type === 'success' ? 'text-emerald-300' : 'text-red-300'
                        }`}
                      >
                        {resendFeedback.text}
                      </p>
                    )}
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleResendVerification}
                        disabled={resendingEmail}
                        className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] cursor-pointer disabled:opacity-50"
                      >
                        {resendingEmail ? 'Sending...' : 'Resend Verification Email'}
                      </button>
                      <Link
                        to="/verify-email"
                        className="text-[11px] underline text-amber-300 hover:text-white"
                      >
                        Open Verify Page
                      </Link>
                    </div>
                  </div>
                )}

                {/* Booking Error Notice */}
                {bookingError && (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-300 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
                    <span>{bookingError}</span>
                  </div>
                )}

                {/* 4. Action Button */}
                {!user ? (
                  <Link
                    id="login-to-book-btn"
                    to={`/login?redirect=/turfs/${turf.id}`}
                    className="block w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold py-3 rounded-xl text-sm transition-all text-center shadow-md shadow-emerald-500/20"
                  >
                    Login to Book →
                  </Link>
                ) : user.role !== 'customer' ? (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300 text-center flex items-center justify-center gap-1.5">
                    <ShieldAlert className="w-4 h-4" />
                    <span>Customer account required to book slots</span>
                  </div>
                ) : (
                  <button
                    id="book-now-btn"
                    onClick={handleBookSlot}
                    disabled={!firstSlot || isBooking || !user.email_verified}
                    className={`w-full font-bold py-3 rounded-xl text-sm transition-all flex items-center justify-center gap-2 cursor-pointer ${
                      !firstSlot || isBooking || !user.email_verified
                        ? 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700/50'
                        : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-[0_0_20px_rgba(16,185,129,0.35)] active:scale-95'
                    }`}
                  >
                    {isBooking ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Securing Slots...</span>
                      </>
                    ) : !user.email_verified ? (
                      <span>Verify Email to Book</span>
                    ) : firstSlot && lastSlot ? (
                      <>
                        <span>Confirm &amp; Book Now • ₹{totalAmount.toLocaleString('en-IN')}</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    ) : (
                      <span>Select Time Range to Book</span>
                    )}
                  </button>
                )}
              </div>
            ) : (
              <div className="bg-amber-500/10 border border-amber-500/30 text-amber-400 rounded-xl py-3 text-center text-sm">
                ⏳ Awaiting Administrator Approval
              </div>
            )}

            {/* Info rows */}
            <div className="mt-4 pt-4 border-t border-slate-800/60">
              <InfoRow
                icon="🕐"
                label="Hours"
                value={`${turf.opening_time?.slice(0, 5) || '—'} – ${
                  turf.closing_time?.slice(0, 5) || '—'
                }`}
              />
              <InfoRow
                icon="⏱️"
                label="Slot Duration"
                value={`${turf.slot_duration_minutes || 60} minutes`}
              />
              {turf.owner?.contact_name && (
                <InfoRow
                  icon="👤"
                  label="Contact"
                  value={turf.owner.contact_name}
                />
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
                  className="w-full text-sm border border-slate-700/60 text-slate-400 hover:text-slate-200 hover:border-slate-500 py-2 rounded-xl transition-colors cursor-pointer"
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

      {/* Booking Success Modal */}
      {bookedSuccess && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fade-in">
          <div className="bg-[#0f1724] border border-emerald-500/30 rounded-2xl max-w-md w-full p-6 text-center shadow-2xl relative space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center mx-auto text-emerald-400">
              <Sparkles className="w-7 h-7" />
            </div>

            <div>
              <h3 className="text-xl font-extrabold text-white">
                Booking Reserved!
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Your reservation at{' '}
                <span className="text-emerald-400 font-semibold">
                  {bookedSuccess.turf_name}
                </span>{' '}
                is confirmed.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 text-left space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Booking Code:</span>
                <span className="font-mono font-bold text-white bg-slate-800 px-2 py-0.5 rounded">
                  {bookedSuccess.booking_code}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Date:</span>
                <span className="font-semibold text-slate-200">
                  {bookedSuccess.booking_date}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Time:</span>
                <span className="font-semibold text-slate-200">
                  {bookedSuccess.start_time_formatted} –{' '}
                  {bookedSuccess.end_time_formatted}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Duration:</span>
                <span className="font-semibold text-slate-200">
                  {formatDuration(bookedSuccess.duration_minutes)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Total Amount:</span>
                <span className="font-extrabold text-emerald-400">
                  ₹{Number(bookedSuccess.total_amount).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-slate-800">
                <span className="text-slate-400">Initial Status:</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/25 uppercase">
                  Pending Payment
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setBookedSuccess(null)}
                className="flex-1 py-2.5 rounded-xl border border-slate-800 text-slate-300 hover:text-white bg-slate-900 text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
              <Link
                to="/my-bookings"
                className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-all shadow-md shadow-emerald-500/20 text-center"
              >
                View My Bookings →
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
