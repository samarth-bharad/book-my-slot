import { useState, useEffect } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import OwnerNav from '../../components/OwnerNav'
import LeafletMapPicker from '../../components/LeafletMapPicker'
import {
  Trophy,
  MapPin,
  Clock,
  Check,
  UploadCloud,
  X,
  Star,
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Loader2,
  CheckCircle2,
} from 'lucide-react'

const AVAILABLE_SPORTS = [
  'Football',
  'Cricket',
  'Badminton',
  'Basketball',
  'Tennis',
  'Volleyball',
  'Table Tennis',
  'Swimming',
]

const AVAILABLE_AMENITIES = [
  'Parking',
  'Washroom',
  'Changing Room',
  'Drinking Water',
  'Floodlights',
  'Seating Area',
  'Equipment Rental',
  'Cafeteria',
  'First Aid Kit',
]

const SLOT_DURATIONS = [30, 60, 90, 120]

export default function EditTurf() {
  const { id } = useParams()
  const { token, user } = useAuth()
  const navigate = useNavigate()

  const [loading, setLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState(null)
  const [loadError, setLoadError] = useState(null)

  // Form Fields
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    turfType: 'Outdoor',
    sports: [],
    address: '',
    city: '',
    state: '',
    pincode: '',
    latitude: 12.9716,
    longitude: 77.5946,
    pricePerHour: '',
    slotDuration: 60,
    openingTime: '06:00',
    closingTime: '23:00',
    amenities: [],
    rules: '',
    isActive: true,
  })

  // Images state: Array of { id, url, file, previewUrl, isCover, caption }
  const [imagesList, setImagesList] = useState([])

  // Load Turf details
  useEffect(() => {
    const fetchTurfDetails = async () => {
      setLoading(true)
      setLoadError(null)
      try {
        const res = await fetch(`/api/turfs/${id}`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        })

        if (!res.ok) {
          throw new Error(`Failed to load turf details (HTTP ${res.status})`)
        }

        const json = await res.json()
        const turf = json.turf

        // Parse sports
        const sports = turf.sports_supported
          ? turf.sports_supported.split(',').map((s) => s.trim())
          : []

        // Parse amenities
        const rawAmenities = turf.amenities
          ? turf.amenities.split(',').map((a) => a.trim())
          : []
        const hasIndoor = rawAmenities.some((a) => a.toLowerCase().includes('indoor'))
        const cleanAmenities = rawAmenities.filter(
          (a) => !a.toLowerCase().includes('type:')
        )

        setFormData({
          name: turf.name || '',
          description: turf.description || '',
          turfType: hasIndoor ? 'Indoor' : 'Outdoor',
          sports,
          address: turf.address || '',
          city: turf.city || '',
          state: turf.state || '',
          pincode: turf.pincode || '',
          latitude: Number(turf.latitude) || 12.9716,
          longitude: Number(turf.longitude) || 77.5946,
          pricePerHour: String(turf.price_per_hour || ''),
          slotDuration: turf.slot_duration_minutes || 60,
          openingTime: turf.opening_time ? turf.opening_time.slice(0, 5) : '06:00',
          closingTime: turf.closing_time ? turf.closing_time.slice(0, 5) : '23:00',
          amenities: cleanAmenities,
          rules: turf.rules || '',
          isActive: Boolean(turf.is_active),
        })

        // Parse existing photos
        if (Array.isArray(turf.images)) {
          setImagesList(
            turf.images.map((img, idx) => ({
              id: String(img.id || idx),
              url: img.image_url,
              previewUrl: img.image_url,
              isCover: Boolean(img.is_cover),
              caption: img.caption || '',
            }))
          )
        }
      } catch (err) {
        setLoadError(err.message || 'Unable to load turf details.')
      } finally {
        setLoading(false)
      }
    }

    if (id && token) {
      fetchTurfDetails()
    }
  }, [id, token])

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: null }))
  }

  const toggleSport = (sport) => {
    setFormData((prev) => {
      const exists = prev.sports.includes(sport)
      const updated = exists
        ? prev.sports.filter((s) => s !== sport)
        : [...prev.sports, sport]
      return { ...prev, sports: updated }
    })
    if (errors.sports) setErrors((prev) => ({ ...prev, sports: null }))
  }

  const toggleAmenity = (amenity) => {
    setFormData((prev) => {
      const exists = prev.amenities.includes(amenity)
      const updated = exists
        ? prev.amenities.filter((a) => a !== amenity)
        : [...prev.amenities, amenity]
      return { ...prev, amenities: updated }
    })
  }

  const handleLocationChange = (lat, lng) => {
    setFormData((prev) => ({
      ...prev,
      latitude: lat,
      longitude: lng,
    }))
  }

  // Handle New File Selection
  const handleImageSelect = (e) => {
    const files = Array.from(e.target.files || [])
    if (files.length === 0) return

    const newItems = []
    for (const file of files) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        alert(`File ${file.name} is not a valid format. Choose JPEG, PNG, or WebP.`)
        continue
      }
      if (file.size > 5 * 1024 * 1024) {
        alert(`File ${file.name} exceeds 5MB limit.`)
        continue
      }

      newItems.push({
        id: Math.random().toString(36).substring(7),
        file,
        previewUrl: URL.createObjectURL(file),
        isCover: imagesList.length === 0 && newItems.length === 0,
        caption: file.name,
      })
    }

    setImagesList((prev) => [...prev, ...newItems])
    e.target.value = ''
  }

  const handleRemoveImage = (id) => {
    setImagesList((prev) => {
      const filtered = prev.filter((img) => img.id !== id)
      if (filtered.length > 0 && !filtered.some((img) => img.isCover)) {
        filtered[0].isCover = true
      }
      return filtered
    })
  }

  const handleSetCover = (id) => {
    setImagesList((prev) =>
      prev.map((img) => ({
        ...img,
        isCover: img.id === id,
      }))
    )
  }

  const validateForm = () => {
    const newErrors = {}
    if (!formData.name.trim() || formData.name.trim().length < 2) {
      newErrors.name = 'Turf name must be at least 2 characters.'
    }
    if (formData.sports.length === 0) {
      newErrors.sports = 'Select at least one supported sport.'
    }
    if (!formData.address.trim()) {
      newErrors.address = 'Full street address is required.'
    }
    if (!formData.city.trim()) {
      newErrors.city = 'City name is required.'
    }
    if (!formData.state.trim()) {
      newErrors.state = 'State is required.'
    }
    if (!formData.pincode.trim() || !/^\d{6}$/.test(formData.pincode.trim())) {
      newErrors.pincode = 'Valid 6-digit PIN code is required.'
    }
    if (isNaN(Number(formData.pricePerHour)) || Number(formData.pricePerHour) <= 0) {
      newErrors.pricePerHour = 'Enter a valid hourly price greater than ₹0.'
    }
    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSubmitError(null)

    if (!validateForm()) {
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }

    setIsSubmitting(true)

    try {
      // Step 1: Upload any newly added files
      const newFilesToUpload = imagesList.filter((img) => img.file)
      let uploadedFileMap = {}

      if (newFilesToUpload.length > 0) {
        const uploadData = new FormData()
        newFilesToUpload.forEach((item) => {
          uploadData.append('images', item.file)
        })

        const uploadRes = await fetch('/api/turfs/upload-images', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: uploadData,
        })

        const uploadJson = await uploadRes.json()
        if (!uploadRes.ok) {
          throw new Error(uploadJson.message || 'Image upload failed.')
        }

        // Map uploaded URLs
        newFilesToUpload.forEach((item, idx) => {
          uploadedFileMap[item.id] = uploadJson.files[idx]?.url
        })
      }

      // Step 2: Build final images payload
      const finalImages = imagesList.map((item, idx) => ({
        url: item.file ? uploadedFileMap[item.id] : item.url,
        is_cover: Boolean(item.isCover),
        caption: item.caption || null,
      }))

      // Step 3: Combine amenities with turfType
      const amenitiesWithTurfType = [
        ...formData.amenities,
        `Type: ${formData.turfType}`,
      ]

      // Step 4: PUT update
      const updateRes = await fetch(`/api/turfs/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: formData.name.trim(),
          description: formData.description.trim(),
          address: formData.address.trim(),
          city: formData.city.trim(),
          state: formData.state.trim(),
          pincode: formData.pincode.trim(),
          latitude: Number(formData.latitude),
          longitude: Number(formData.longitude),
          sports_supported: formData.sports,
          price_per_hour: Number(formData.pricePerHour),
          slot_duration_minutes: Number(formData.slotDuration),
          opening_time: `${formData.openingTime}:00`,
          closing_time: `${formData.closingTime}:00`,
          amenities: amenitiesWithTurfType,
          rules: formData.rules.trim(),
          is_active: formData.isActive,
          images: finalImages,
        }),
      })

      const updateJson = await updateRes.json()

      if (!updateRes.ok) {
        throw new Error(updateJson.message || 'Failed to update turf listing.')
      }

      navigate('/owner/turfs', {
        state: {
          successMessage: updateJson.message || 'Turf listing updated successfully.',
        },
      })
    } catch (err) {
      setSubmitError(err.message || 'An error occurred while updating the turf.')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } finally {
      setIsSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="py-24 text-center space-y-3">
        <Loader2 className="w-8 h-8 mx-auto animate-spin text-emerald-400" />
        <p className="text-sm text-slate-400">Loading turf configuration...</p>
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="p-6 rounded-2xl bg-red-500/10 border border-red-500/25 text-center max-w-lg mx-auto space-y-3">
        <AlertCircle className="w-8 h-8 text-red-400 mx-auto" />
        <h3 className="text-base font-bold text-white">Failed to load turf</h3>
        <p className="text-xs text-red-300">{loadError}</p>
        <Link
          to="/owner/turfs"
          className="inline-block px-4 py-2 rounded-xl text-xs font-semibold bg-slate-900 border border-slate-800 text-slate-300 hover:text-white"
        >
          Return to My Turfs
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div>
        <Link
          to="/owner/turfs"
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white font-medium mb-2 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to My Turfs</span>
        </Link>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
          Edit Turf Listing
        </h1>
        <p className="text-xs sm:text-sm text-slate-400">
          Update venue details, amenities, pricing, map position, and gallery images.
        </p>
      </div>

      <OwnerNav />

      {/* Review Notice Alert */}
      <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-300 text-xs sm:text-sm flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
        <div>
          <span className="font-bold">Important Audit Notice:</span> Editing your turf listing
          will automatically submit it for administrator review, resetting its status to{' '}
          <span className="font-bold underline">Pending Review</span> until approved.
        </div>
      </div>

      {/* Error Alert */}
      {submitError && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/25 text-red-300 text-sm flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
          <div>
            <h4 className="font-bold">Update Failed</h4>
            <p className="text-xs text-red-300/90 mt-0.5">{submitError}</p>
          </div>
        </div>
      )}

      {/* Form */}
      <form onSubmit={handleSubmit} className="space-y-8">
        {/* SECTION 1: BASIC INFORMATION */}
        <div className="p-6 rounded-2xl bg-[#0f1724] border border-slate-800/80 space-y-5">
          <div className="border-b border-slate-800 pb-3">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Trophy className="w-5 h-5 text-emerald-400" />
              <span>1. Basic Information</span>
            </h2>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                Turf / Arena Name *
              </label>
              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                className={`w-full px-4 py-2.5 rounded-xl bg-slate-900 border text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all ${
                  errors.name ? 'border-red-500/80 bg-red-500/5' : 'border-slate-800'
                }`}
              />
              {errors.name && <p className="text-xs text-red-400 mt-1">{errors.name}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                Description
              </label>
              <textarea
                name="description"
                rows={3}
                value={formData.description}
                onChange={handleChange}
                className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
                  Turf Type
                </label>
                <div className="flex items-center gap-3">
                  {['Outdoor', 'Indoor'].map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setFormData((prev) => ({ ...prev, turfType: type }))}
                      className={`flex-1 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                        formData.turfType === type
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {type} Arena
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                  Rules & Guidance
                </label>
                <input
                  type="text"
                  name="rules"
                  value={formData.rules}
                  onChange={handleChange}
                  className="w-full px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
                Supported Sports * (Select all that apply)
              </label>
              <div className="flex flex-wrap gap-2">
                {AVAILABLE_SPORTS.map((sport) => {
                  const selected = formData.sports.includes(sport)
                  return (
                    <button
                      key={sport}
                      type="button"
                      onClick={() => toggleSport(sport)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-all cursor-pointer ${
                        selected
                          ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-md shadow-emerald-500/20'
                          : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
                      }`}
                    >
                      {selected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      <span>{sport}</span>
                    </button>
                  )
                })}
              </div>
              {errors.sports && <p className="text-xs text-red-400 mt-1">{errors.sports}</p>}
            </div>
          </div>
        </div>

        {/* SECTION 2: LOCATION & MAP */}
        <div className="p-6 rounded-2xl bg-[#0f1724] border border-slate-800/80 space-y-5">
          <div className="border-b border-slate-800 pb-3">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <MapPin className="w-5 h-5 text-emerald-400" />
              <span>2. Location & Interactive Map</span>
            </h2>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                Complete Street Address *
              </label>
              <input
                type="text"
                name="address"
                value={formData.address}
                onChange={handleChange}
                className={`w-full px-4 py-2.5 rounded-xl bg-slate-900 border text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all ${
                  errors.address ? 'border-red-500/80 bg-red-500/5' : 'border-slate-800'
                }`}
              />
              {errors.address && <p className="text-xs text-red-400 mt-1">{errors.address}</p>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                  City *
                </label>
                <input
                  type="text"
                  name="city"
                  value={formData.city}
                  onChange={handleChange}
                  className={`w-full px-4 py-2.5 rounded-xl bg-slate-900 border text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all ${
                    errors.city ? 'border-red-500/80 bg-red-500/5' : 'border-slate-800'
                  }`}
                />
                {errors.city && <p className="text-xs text-red-400 mt-1">{errors.city}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                  State *
                </label>
                <input
                  type="text"
                  name="state"
                  value={formData.state}
                  onChange={handleChange}
                  className={`w-full px-4 py-2.5 rounded-xl bg-slate-900 border text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all ${
                    errors.state ? 'border-red-500/80 bg-red-500/5' : 'border-slate-800'
                  }`}
                />
                {errors.state && <p className="text-xs text-red-400 mt-1">{errors.state}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                  PIN Code *
                </label>
                <input
                  type="text"
                  name="pincode"
                  maxLength={6}
                  value={formData.pincode}
                  onChange={handleChange}
                  className={`w-full px-4 py-2.5 rounded-xl bg-slate-900 border text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all ${
                    errors.pincode ? 'border-red-500/80 bg-red-500/5' : 'border-slate-800'
                  }`}
                />
                {errors.pincode && <p className="text-xs text-red-400 mt-1">{errors.pincode}</p>}
              </div>
            </div>

            {/* Map */}
            <div className="pt-2">
              <LeafletMapPicker
                latitude={formData.latitude}
                longitude={formData.longitude}
                onLocationChange={handleLocationChange}
                cityName={formData.city}
              />
            </div>
          </div>
        </div>

        {/* SECTION 3: PRICING & TIMINGS */}
        <div className="p-6 rounded-2xl bg-[#0f1724] border border-slate-800/80 space-y-5">
          <div className="border-b border-slate-800 pb-3">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Clock className="w-5 h-5 text-emerald-400" />
              <span>3. Pricing & Timings</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                Hourly Price (₹) *
              </label>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-slate-500 font-semibold">₹</span>
                <input
                  type="number"
                  name="pricePerHour"
                  value={formData.pricePerHour}
                  onChange={handleChange}
                  className={`w-full pl-8 pr-4 py-2.5 rounded-xl bg-slate-900 border text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all ${
                    errors.pricePerHour ? 'border-red-500/80 bg-red-500/5' : 'border-slate-800'
                  }`}
                />
              </div>
              {errors.pricePerHour && (
                <p className="text-xs text-red-400 mt-1">{errors.pricePerHour}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                Slot Duration
              </label>
              <select
                name="slotDuration"
                value={formData.slotDuration}
                onChange={handleChange}
                className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all cursor-pointer"
              >
                {SLOT_DURATIONS.map((dur) => (
                  <option key={dur} value={dur}>
                    {dur} Minutes
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                Opening Time
              </label>
              <input
                type="time"
                name="openingTime"
                value={formData.openingTime}
                onChange={handleChange}
                className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                Closing Time
              </label>
              <input
                type="time"
                name="closingTime"
                value={formData.closingTime}
                onChange={handleChange}
                className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
              />
            </div>
          </div>
        </div>

        {/* SECTION 4: AMENITIES */}
        <div className="p-6 rounded-2xl bg-[#0f1724] border border-slate-800/80 space-y-5">
          <div className="border-b border-slate-800 pb-3">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              <span>4. Amenities</span>
            </h2>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {AVAILABLE_AMENITIES.map((amenity) => {
              const selected = formData.amenities.includes(amenity)
              return (
                <button
                  key={amenity}
                  type="button"
                  onClick={() => toggleAmenity(amenity)}
                  className={`p-3 rounded-xl border text-left text-xs font-medium flex items-center justify-between transition-all cursor-pointer ${
                    selected
                      ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
                  }`}
                >
                  <span>{amenity}</span>
                  <div
                    className={`w-4 h-4 rounded-md border flex items-center justify-center ${
                      selected
                        ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                        : 'border-slate-700'
                    }`}
                  >
                    {selected && <Check className="w-3 h-3 stroke-[3]" />}
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        {/* SECTION 5: GALLERY & COVER */}
        <div className="p-6 rounded-2xl bg-[#0f1724] border border-slate-800/80 space-y-5">
          <div className="border-b border-slate-800 pb-3">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <UploadCloud className="w-5 h-5 text-emerald-400" />
              <span>5. Photos & Cover Image</span>
            </h2>
          </div>

          <div className="relative border-2 border-dashed border-slate-800 hover:border-emerald-500/50 rounded-2xl p-6 text-center transition-colors bg-slate-950/40">
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              onChange={handleImageSelect}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
            <div className="flex flex-col items-center justify-center space-y-2 pointer-events-none">
              <UploadCloud className="w-8 h-8 text-emerald-400" />
              <p className="text-sm font-semibold text-white">Upload more venue photos</p>
              <p className="text-xs text-slate-400">JPEG, PNG, WebP up to 5MB</p>
            </div>
          </div>

          {imagesList.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2">
              {imagesList.map((img) => (
                <div
                  key={img.id}
                  className={`relative rounded-xl overflow-hidden border group aspect-video bg-slate-900 ${
                    img.isCover
                      ? 'border-emerald-400 ring-2 ring-emerald-500/30'
                      : 'border-slate-800'
                  }`}
                >
                  <img
                    src={img.previewUrl || img.url}
                    alt="Turf"
                    className="w-full h-full object-cover"
                  />

                  <button
                    type="button"
                    onClick={() => handleSetCover(img.id)}
                    className={`absolute top-2 left-2 px-2 py-1 rounded-md text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                      img.isCover
                        ? 'bg-emerald-500 text-slate-950 shadow-md'
                        : 'bg-black/60 text-slate-300 hover:text-white backdrop-blur-sm'
                    }`}
                  >
                    <Star className={`w-3 h-3 ${img.isCover ? 'fill-slate-950' : ''}`} />
                    <span>{img.isCover ? 'Cover' : 'Set Cover'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleRemoveImage(img.id)}
                    className="absolute top-2 right-2 p-1.5 rounded-md bg-black/60 hover:bg-red-500 text-white transition-all cursor-pointer backdrop-blur-sm"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
          <Link
            to="/owner/turfs"
            className="px-5 py-2.5 rounded-xl text-sm font-semibold text-slate-400 hover:text-white bg-slate-900 border border-slate-800"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-6 py-2.5 rounded-xl text-sm font-bold bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 shadow-lg shadow-emerald-500/25 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Saving Changes...</span>
              </>
            ) : (
              <span>Save Changes & Submit for Review</span>
            )}
          </button>
        </div>
      </form>
    </div>
  )
}
