import { useState, useEffect } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import {
  UserPlus,
  Mail,
  Lock,
  Eye,
  EyeOff,
  User,
  Phone,
  Building,
  MapPin,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react'

// Indian mobile: exactly 10 digits starting with 6-9, optionally prefixed with +91, 91, or 0
const INDIAN_PHONE_REGEX = /^(?:\+91[\s-]?|91[\s-]?|0)?([6-9]\d{9})$/
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/

export default function Register() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { register, isAuthenticated } = useAuth()

  const initialRole = searchParams.get('role') === 'owner' ? 'owner' : 'customer'
  const [role, setRole] = useState(initialRole)

  const [formData, setFormData] = useState({
    full_name: '',
    email: '',
    phone: '',
    password: '',
    business_name: '',
    business_address: '',
  })
  const [fieldErrors, setFieldErrors] = useState({})
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/', { replace: true })
    }
  }, [isAuthenticated, navigate])

  const clearFieldError = (name) =>
    setFieldErrors((prev) => { const n = { ...prev }; delete n[name]; return n })

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))
    clearFieldError(name)
    if (errorMessage) setErrorMessage('')
  }

  const handleRoleChange = (selectedRole) => {
    if (selectedRole === 'customer' || selectedRole === 'owner') {
      setRole(selectedRole)
      if (errorMessage) setErrorMessage('')
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setErrorMessage('')
    setSuccessMessage('')

    const fullName = formData.full_name.trim()
    const email = formData.email.trim().toLowerCase()
    const rawPhone = formData.phone.trim()
    const password = formData.password
    const businessName = formData.business_name.trim()
    const businessAddress = formData.business_address.trim()

    const errors = {}

    if (!fullName || fullName.length < 2) {
      errors.full_name = 'Full name must be at least 2 characters.'
    }

    if (!email) {
      errors.email = 'Email address is required.'
    } else if (!EMAIL_REGEX.test(email)) {
      errors.email = 'Please enter a valid email address (e.g. user@example.com).'
    }

    // Indian mobile validation: strip spaces/hyphens, check 10 digits starting with 6-9 (optional +91/91/0 prefix)
    const cleanedPhone = rawPhone.replace(/[\s-]/g, '')
    const phoneMatch = cleanedPhone.match(INDIAN_PHONE_REGEX)
    if (!rawPhone) {
      errors.phone = 'Phone number is required.'
    } else if (!phoneMatch) {
      errors.phone = 'Enter a valid 10-digit Indian mobile number (e.g. 9876543210 or +91 9876543210).'
    }
    const phone = phoneMatch ? phoneMatch[1] : rawPhone

    if (!password || password.length < 6) {
      errors.password = 'Password must be at least 6 characters.'
    }

    if (role === 'owner' && !businessName) {
      errors.business_name = 'Business / arena name is required for Turf Owner accounts.'
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      return
    }

    setLoading(true)

    try {
      const payload = {
        full_name: fullName,
        email,
        phone,
        password,
        role,
        ...(role === 'owner' && {
          business_name: businessName,
          business_address: businessAddress || null,
        }),
      }

      const regResult = await register(payload)

      setSuccessMessage(
        role === 'owner'
          ? 'Turf Owner account registered! Your listing will be reviewed by an admin.'
          : regResult?.message || 'Customer account created! Please verify your email before booking.'
      )

      setTimeout(() => {
        navigate('/', { replace: true })
      }, 900)
    } catch (err) {
      const msg = err.message || ''
      const lower = msg.toLowerCase()
      if (
        err.field === 'email' ||
        (lower.includes('email') && (lower.includes('already exists') || lower.includes('duplicate')))
      ) {
        setFieldErrors({ email: 'An account with this email already exists. Try signing in.' })
      } else if (
        err.field === 'phone' ||
        ((lower.includes('phone') || lower.includes('mobile')) &&
          (lower.includes('already exists') || lower.includes('duplicate') || lower.includes('valid')))
      ) {
        setFieldErrors({ phone: msg || 'An account with this mobile number already exists.' })
      } else if (err.field) {
        setFieldErrors({ [err.field]: msg })
      } else {
        setErrorMessage(msg || 'Registration failed. Please check your information.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-[calc(100vh-180px)] flex items-center justify-center py-6 px-4">
      <div className="max-w-lg w-full space-y-6">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 mb-1">
            <UserPlus className="w-5 h-5" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Create an Account
          </h1>
          <p className="text-xs sm:text-sm text-slate-400">
            Already registered?{' '}
            <Link
              to="/login"
              className="font-medium text-emerald-400 hover:text-emerald-300 underline underline-offset-4"
            >
              Sign in here
            </Link>
          </p>
        </div>

        {/* Role Selector Capsule */}
        <div className="bg-[#05080f] p-1.5 rounded-2xl border border-slate-800 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleRoleChange('customer')}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              role === 'customer'
                ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/15'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <User className="w-4 h-4" />
            <span>Book Turfs (Customer)</span>
          </button>
          <button
            type="button"
            onClick={() => handleRoleChange('owner')}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              role === 'owner'
                ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/15'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Building className="w-4 h-4" />
            <span>List My Turf (Owner)</span>
          </button>
        </div>

        {/* Form Container */}
        <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl space-y-5 backdrop-blur">
          {/* Error Alert */}
          {errorMessage && (
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-300 text-xs sm:text-sm">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-400 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Success Alert */}
          {successMessage && (
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs sm:text-sm">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400 mt-0.5" />
              <span>{successMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Full Name */}
            <div className="space-y-1.5">
              <label
                htmlFor="full_name"
                className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300"
              >
                Full Name
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <User className="w-4 h-4" />
                </div>
                <input
                  id="full_name"
                  name="full_name"
                  type="text"
                  autoComplete="name"
                  value={formData.full_name}
                  onChange={handleChange}
                  placeholder="e.g. Rahul Sharma"
                  className={`w-full pl-10 pr-4 py-2.5 bg-[#05080f] border rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-1 transition-colors ${
                    fieldErrors.full_name
                      ? 'border-red-500/60 focus:border-red-500 focus:ring-red-500/30'
                      : 'border-slate-800 focus:border-emerald-500 focus:ring-emerald-500'
                  }`}
                />
              </div>
              {fieldErrors.full_name && (
                <p className="text-xs text-red-400 flex items-center gap-1 mt-1">
                  <AlertCircle className="w-3 h-3 flex-shrink-0" />{fieldErrors.full_name}
                </p>
              )}
            </div>

            {/* Email & Phone Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="email"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300"
                >
                  Email Address
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    value={formData.email}
                    onChange={handleChange}
                    placeholder="you@example.com"
                    className={`w-full pl-10 pr-4 py-2.5 bg-[#05080f] border rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-1 transition-colors ${
                      fieldErrors.email
                        ? 'border-red-500/60 focus:border-red-500 focus:ring-red-500/30'
                        : 'border-slate-800 focus:border-emerald-500 focus:ring-emerald-500'
                    }`}
                  />
                </div>
                {fieldErrors.email && (
                  <p className="text-xs text-red-400 flex items-center gap-1 mt-1">
                    <AlertCircle className="w-3 h-3 flex-shrink-0" />{fieldErrors.email}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="phone"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300"
                >
                  Mobile Number
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Phone className="w-4 h-4" />
                  </div>
                  <input
                    id="phone"
                    name="phone"
                    type="tel"
                    maxLength={14}
                    value={formData.phone}
                    onChange={handleChange}
                    placeholder="9876543210"
                    className={`w-full pl-10 pr-4 py-2.5 bg-[#05080f] border rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-1 transition-colors ${
                      fieldErrors.phone
                        ? 'border-red-500/60 focus:border-red-500 focus:ring-red-500/30'
                        : 'border-slate-800 focus:border-emerald-500 focus:ring-emerald-500'
                    }`}
                  />
                </div>
                {fieldErrors.phone ? (
                  <p className="text-xs text-red-400 flex items-center gap-1 mt-1">
                    <AlertCircle className="w-3 h-3 flex-shrink-0" />{fieldErrors.phone}
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-500 mt-1">10-digit Indian mobile (e.g. 9876543210 or +91 9876543210)</p>
                )}
              </div>
            </div>

            {/* Password */}
            <div className="space-y-1.5">
              <label
                htmlFor="password"
                className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300"
              >
                Password (min. 6 characters)
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={formData.password}
                  onChange={handleChange}
                  placeholder="••••••••"
                  className={`w-full pl-10 pr-10 py-2.5 bg-[#05080f] border rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-1 transition-colors ${
                    fieldErrors.password
                      ? 'border-red-500/60 focus:border-red-500 focus:ring-red-500/30'
                      : 'border-slate-800 focus:border-emerald-500 focus:ring-emerald-500'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-200 focus:outline-none"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {fieldErrors.password && (
                <p className="text-xs text-red-400 flex items-center gap-1 mt-1">
                  <AlertCircle className="w-3 h-3 flex-shrink-0" />{fieldErrors.password}
                </p>
              )}
            </div>

            {/* Turf Owner Specific Section */}
            {role === 'owner' && (
              <div className="pt-3 border-t border-slate-800 space-y-4">
                <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold uppercase tracking-wider">
                  <Building className="w-4 h-4" />
                  <span>Turf Facility Details</span>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="business_name"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300"
                  >
                    Business / Arena Name *
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <Building className="w-4 h-4" />
                    </div>
                    <input
                      id="business_name"
                      name="business_name"
                      type="text"
                      value={formData.business_name}
                      onChange={handleChange}
                      placeholder="e.g. Apex Football Arena"
                      className={`w-full pl-10 pr-4 py-2.5 bg-[#05080f] border rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-1 transition-colors ${
                        fieldErrors.business_name
                          ? 'border-red-500/60 focus:border-red-500 focus:ring-red-500/30'
                          : 'border-slate-800 focus:border-emerald-500 focus:ring-emerald-500'
                      }`}
                    />
                  </div>
                  {fieldErrors.business_name && (
                    <p className="text-xs text-red-400 flex items-center gap-1 mt-1">
                      <AlertCircle className="w-3 h-3 flex-shrink-0" />{fieldErrors.business_name}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="business_address"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300"
                  >
                    Arena Address (City, Area)
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <MapPin className="w-4 h-4" />
                    </div>
                    <input
                      id="business_address"
                      name="business_address"
                      type="text"
                      value={formData.business_address}
                      onChange={handleChange}
                      placeholder="e.g. 100 Ring Road, Bangalore"
                      className="w-full pl-10 pr-4 py-2.5 bg-[#05080f] border border-slate-800 rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-colors"
                    />
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-300/90 leading-relaxed">
                  Turf owner registrations are reviewed by platform administrators before public slot listings and booking engines go live.
                </div>
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-semibold bg-emerald-500 hover:bg-emerald-400 active:scale-98 text-slate-950 shadow-md shadow-emerald-500/20 disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer font-sans"
            >
              {loading ? (
                <>
                  <div className="w-4 h-4 border-2 border-slate-950 border-t-transparent rounded-full animate-spin"></div>
                  <span>Creating Account...</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  <span>
                    {role === 'owner' ? 'Register as Turf Owner' : 'Create Customer Account'}
                  </span>
                </>
              )}
            </button>
          </form>

          {/* Security note */}
          <div className="pt-3 border-t border-slate-800/80 text-center text-xs text-slate-400">
            Passwords hashed with bcrypt. Admin accounts are managed privately.
          </div>
        </div>
      </div>
    </div>
  )
}
