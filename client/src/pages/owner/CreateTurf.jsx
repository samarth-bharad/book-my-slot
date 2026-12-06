import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import OwnerNav from '../../components/OwnerNav'
import LeafletMapPicker from '../../components/LeafletMapPicker'
import {
  Trophy,
  MapPin,
  Clock,
  IndianRupee,
  Check,
  UploadCloud,
  X,
  Star,
  AlertCircle,
  Building,
  CheckCircle2,
  ArrowLeft,
  Loader2,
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

export default function CreateTurf() {
  const { token, user } = useAuth()
  const navigate = useNavigate()

  // Form Fields State
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    turfType: 'Outdoor', // 'Indoor' | 'Outdoor'
    sports: ['Football'],
    address: '',
    city: 'Bangalore',
    state: 'Karnataka',
    pincode: '',
    latitude: 12.9716,
    longitude: 77.5946,
    pricePerHour: '1200',
    slotDuration: 60,
    openingTime: '06:00',
    closingTime: '23:00',
    amenities: ['Parking', 'Washroom', 'Floodlights', 'Drinking Water'],
    rules: 'Proper sports shoes required. No smoking or alcohol on the premises.',
  })

  // Images state: Array of { file, previewUrl, isCover, serverUrl }
  const [selectedImages, setSelectedImages] = useState([])
  const [uploadProgress, setUploadProgress] = useState(0)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState(null)

  // Handle Field Changes
  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: null }))
    }
  }

  // Toggle Sport Selection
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

  // Toggle Amenity Selection
  const toggleAmenity = (amenity) => {
    setFormData((prev) => {
      const exists = prev.amenities.includes(amenity)
      const updated = exists
        ? prev.amenities.filter((a) => a !== amenity)
        : [...prev.amenities, amenity]
      return { ...prev, amenities: updated }
    })
  }

  // Update Map Location Coordinates
  const handleLocationChange = (lat, lng) => {
    setFormData((prev) => ({
      ...prev,
      latitude: lat,
      longitude: lng,
    }))
  }

  // Handle Image File Selection
  const handleImageSelect = (e) => {
    const files = Array.from(e.target.files || [])
    if (files.length === 0) return

    const newItems = []
    for (const file of files) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        alert(`File ${file.name} is not a valid format. Please choose JPEG, PNG, or WebP.`)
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
        isCover: selectedImages.length === 0 && newItems.length === 0,
        caption: file.name,
      })
    }

    setSelectedImages((prev) => [...prev, ...newItems])
    e.target.value = ''
  }

  // Remove Selected Image
  const handleRemoveImage = (id) => {
    setSelectedImages((prev) => {
      const filtered = prev.filter((img) => img.id !== id)
      // If we removed the cover, set first remaining image as cover
      if (filtered.length > 0 && !filtered.some((img) => img.isCover)) {
        filtered[0].isCover = true
      }
      return filtered
    })
  }

  // Set Cover Image
  const handleSetCover = (id) => {
    setSelectedImages((prev) =>
      prev.map((img) => ({
        ...img,
        isCover: img.id === id,
      }))
    )
  }

  // Validate form inputs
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
      newErrors.pincode = 'Valid 6-digit Indian PIN code is required.'
    }
    if (isNaN(Number(formData.pricePerHour)) || Number(formData.pricePerHour) <= 0) {
      newErrors.pricePerHour = 'Enter a valid hourly price greater than ₹0.'
    }
    if (
      isNaN(Number(formData.latitude)) ||
      Number(formData.latitude) < -90 ||
      Number(formData.latitude) > 90
    ) {
      newErrors.latitude = 'Valid latitude between -90 and 90 is required.'
    }
    if (
      isNaN(Number(formData.longitude)) ||
      Number(formData.longitude) < -180 ||
      Number(formData.longitude) > 180
    ) {
      newErrors.longitude = 'Valid longitude between -180 and 180 is required.'
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  // Form Submit Handler
  const handleSubmit = async (e) => {
    e.preventDefault()
    setSubmitError(null)

    if (!validateForm()) {
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }

    setIsSubmitting(true)
    setUploadProgress(10)

    try {
      // Step 1: Upload images if any local files were selected
      let uploadedImagesPayload = []
      if (selectedImages.length > 0) {
        setUploadProgress(30)
        const uploadData = new FormData()
        selectedImages.forEach((item) => {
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

        setUploadProgress(70)

        // Correlate cover flags
        uploadedImagesPayload = uploadJson.files.map((fileObj, idx) => ({
          url: fileObj.url,
          is_cover: selectedImages[idx]?.isCover || idx === 0,
          caption: selectedImages[idx]?.caption || null,
        }))
      }

      setUploadProgress(85)

      // Step 2: Combine amenities with turfType
      const amenitiesWithTurfType = [
        ...formData.amenities,
        `Type: ${formData.turfType}`,
      ]

      // Step 3: Create Turf record
      const createRes = await fetch('/api/turfs', {
        method: 'POST',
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
          images: uploadedImagesPayload,
        }),
      })

      const createJson = await createRes.json()

      if (!createRes.ok) {
        throw new Error(createJson.message || 'Failed to create turf listing.')
      }

      setUploadProgress(100)

      // Redirect to My Turfs
      navigate('/owner/turfs', {
        state: {
          successMessage:
            'Turf submitted successfully! Your listing has entered the administrative review queue.',
        },
      })
    } catch (err) {
      setSubmitError(err.message || 'An error occurred during turf submission.')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <Link
            to="/owner/turfs"
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white font-medium mb-2 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to My Turfs</span>
          </Link>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Add New Turf
          </h1>
          <p className="text-xs sm:text-sm text-slate-400">
            Submit your sports arena for administrative approval and listing on the PlayMapJS directory.
          </p>
        </div>
      </div>

      <OwnerNav />

      {/* Submit Error Banner */}
      {submitError && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/25 text-red-300 text-sm flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
          <div>
            <h4 className="font-bold">Submission Failed</h4>
            <p className="text-xs text-red-300/90 mt-0.5">{submitError}</p>
          </div>
        </div>
      )}

      {/* Multi-Section Form */}
      <form onSubmit={handleSubmit} className="space-y-8">
        {/* SECTION 1: BASIC INFORMATION */}
        <div className="p-6 rounded-2xl bg-[#0f1724] border border-slate-800/80 space-y-5">
          <div className="border-b border-slate-800 pb-3">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Trophy className="w-5 h-5 text-emerald-400" />
              <span>1. Basic Information</span>
            </h2>
            <p className="text-xs text-slate-400">
              Identity, primary sport offerings, and arena type.
            </p>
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
                placeholder="e.g. KickOff Arena Indiranagar"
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
                placeholder="Describe your arena, surface type (FIFA approved turf, wooden court), facilities, and seating capacity..."
                className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Turf Type */}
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

              {/* Rules / Guidance */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                  Rules & Guidance
                </label>
                <input
                  type="text"
                  name="rules"
                  value={formData.rules}
                  onChange={handleChange}
                  placeholder="e.g. Flat shoes only, No smoking, Report 10 mins prior"
                  className="w-full px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                />
              </div>
            </div>

            {/* Sports Supported */}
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
            <p className="text-xs text-slate-400">
              Provide the postal address and pinpoint exact GPS coordinates on OpenStreetMap.
            </p>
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
                placeholder="e.g. No. 42, 100 Feet Road, HAL 2nd Stage, Indiranagar"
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
                  placeholder="e.g. Bangalore"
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
                  placeholder="e.g. Karnataka"
                  className={`w-full px-4 py-2.5 rounded-xl bg-slate-900 border text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all ${
                    errors.state ? 'border-red-500/80 bg-red-500/5' : 'border-slate-800'
                  }`}
                />
                {errors.state && <p className="text-xs text-red-400 mt-1">{errors.state}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                  PIN Code * (6 digits)
                </label>
                <input
                  type="text"
                  name="pincode"
                  maxLength={6}
                  value={formData.pincode}
                  onChange={handleChange}
                  placeholder="e.g. 560038"
                  className={`w-full px-4 py-2.5 rounded-xl bg-slate-900 border text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all ${
                    errors.pincode ? 'border-red-500/80 bg-red-500/5' : 'border-slate-800'
                  }`}
                />
                {errors.pincode && <p className="text-xs text-red-400 mt-1">{errors.pincode}</p>}
              </div>
            </div>

            {/* Coordinates Fields & Interactive Map */}
            <div className="pt-2">
              <LeafletMapPicker
                latitude={formData.latitude}
                longitude={formData.longitude}
                onLocationChange={handleLocationChange}
                cityName={formData.city}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">
                  Latitude (-90 to 90)
                </label>
                <input
                  type="number"
                  step="0.0001"
                  name="latitude"
                  value={formData.latitude}
                  onChange={handleChange}
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">
                  Longitude (-180 to 180)
                </label>
                <input
                  type="number"
                  step="0.0001"
                  name="longitude"
                  value={formData.longitude}
                  onChange={handleChange}
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-300 font-mono"
                />
              </div>
            </div>
          </div>
        </div>

        {/* SECTION 3: PRICING & TIMING */}
        <div className="p-6 rounded-2xl bg-[#0f1724] border border-slate-800/80 space-y-5">
          <div className="border-b border-slate-800 pb-3">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Clock className="w-5 h-5 text-emerald-400" />
              <span>3. Pricing & Operational Hours</span>
            </h2>
            <p className="text-xs text-slate-400">
              Configure rental rates and slot allocation timings.
            </p>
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
                  min="1"
                  value={formData.pricePerHour}
                  onChange={handleChange}
                  placeholder="1200"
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
              <span>4. Venue Amenities</span>
            </h2>
            <p className="text-xs text-slate-400">
              Highlight the facilities and features accessible to players.
            </p>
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

        {/* SECTION 5: IMAGE UPLOADS */}
        <div className="p-6 rounded-2xl bg-[#0f1724] border border-slate-800/80 space-y-5">
          <div className="border-b border-slate-800 pb-3">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <UploadCloud className="w-5 h-5 text-emerald-400" />
              <span>5. Venue Photos & Cover Image</span>
            </h2>
            <p className="text-xs text-slate-400">
              Upload multiple images (JPEG, PNG, WebP up to 5MB each). Select one cover photo to display in search cards.
            </p>
          </div>

          {/* Upload Dropzone */}
          <div className="relative border-2 border-dashed border-slate-800 hover:border-emerald-500/50 rounded-2xl p-6 text-center transition-colors bg-slate-950/40">
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              onChange={handleImageSelect}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
            <div className="flex flex-col items-center justify-center space-y-2 pointer-events-none">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
                <UploadCloud className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-white">
                Click or drag & drop turf photos here
              </p>
              <p className="text-xs text-slate-400">
                Supports JPG, PNG, and WebP (Max 5MB per file, up to 10 images)
              </p>
            </div>
          </div>

          {/* Image Previews Grid */}
          {selectedImages.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Selected Photos ({selectedImages.length})</span>
                <span className="text-emerald-400">Click the star badge to set cover photo</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {selectedImages.map((img) => (
                  <div
                    key={img.id}
                    className={`relative rounded-xl overflow-hidden border group aspect-video bg-slate-900 ${
                      img.isCover
                        ? 'border-emerald-400 ring-2 ring-emerald-500/30'
                        : 'border-slate-800'
                    }`}
                  >
                    <img
                      src={img.previewUrl}
                      alt="Turf preview"
                      className="w-full h-full object-cover"
                    />

                    {/* Cover Badge / Selector */}
                    <button
                      type="button"
                      onClick={() => handleSetCover(img.id)}
                      className={`absolute top-2 left-2 px-2 py-1 rounded-md text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                        img.isCover
                          ? 'bg-emerald-500 text-slate-950 shadow-md'
                          : 'bg-black/60 text-slate-300 hover:text-white backdrop-blur-sm'
                      }`}
                    >
                      <Star
                        className={`w-3 h-3 ${img.isCover ? 'fill-slate-950' : ''}`}
                      />
                      <span>{img.isCover ? 'Cover' : 'Set Cover'}</span>
                    </button>

                    {/* Remove Button */}
                    <button
                      type="button"
                      onClick={() => handleRemoveImage(img.id)}
                      className="absolute top-2 right-2 p-1.5 rounded-md bg-black/60 hover:bg-red-500 text-white transition-all cursor-pointer backdrop-blur-sm"
                      title="Remove image"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>

                    {/* File name bar */}
                    <div className="absolute bottom-0 inset-x-0 bg-black/60 backdrop-blur-sm px-2 py-1 text-[10px] text-slate-300 truncate">
                      {img.caption}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Progress Bar during submission */}
        {isSubmitting && (
          <div className="space-y-1.5 p-4 rounded-xl bg-slate-900 border border-slate-800">
            <div className="flex items-center justify-between text-xs text-slate-300 font-medium">
              <span className="flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                Uploading assets and submitting arena listing...
              </span>
              <span>{uploadProgress}%</span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${uploadProgress}%` }}
              ></div>
            </div>
          </div>
        )}

        {/* Submit Actions */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
          <Link
            to="/owner/turfs"
            className="px-5 py-2.5 rounded-xl text-sm font-semibold text-slate-400 hover:text-white bg-slate-900 border border-slate-800 hover:border-slate-700 transition-all"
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
                <span>Submitting Listing...</span>
              </>
            ) : (
              <span>Submit Turf for Approval</span>
            )}
          </button>
        </div>
      </form>
    </div>
  )
}
