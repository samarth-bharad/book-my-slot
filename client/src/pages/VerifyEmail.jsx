import { useState, useEffect } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import {
  Mail,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react'

export default function VerifyEmail() {
  const [searchParams] = useSearchParams()
  const tokenParam = searchParams.get('token')
  const { user, token: authToken, refreshUser } = useAuth()

  const [verifying, setVerifying] = useState(Boolean(tokenParam))
  const [verifyResult, setVerifyResult] = useState(null) // { status: 'success'|'error', message, code }

  // Resend state
  const [emailInput, setEmailInput] = useState(user?.email || '')
  const [resending, setResending] = useState(false)
  const [resendMessage, setResendMessage] = useState(null) // { type: 'success'|'error', text }
  const [cooldown, setCooldown] = useState(0)

  useEffect(() => {
    if (user?.email && !emailInput) {
      setEmailInput(user.email)
    }
  }, [user?.email, emailInput])

  // Verify token on mount if ?token= is in URL
  useEffect(() => {
    if (!tokenParam) return

    let cancelled = false
    async function performVerification() {
      setVerifying(true)
      setVerifyResult(null)
      try {
        const res = await fetch('/api/auth/verify-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: tokenParam }),
        })

        const json = await res.json()
        if (cancelled) return

        if (res.ok) {
          setVerifyResult({
            status: 'success',
            message: json.message || 'Email verified successfully!',
          })
          if (authToken && refreshUser) {
            await refreshUser()
          }
        } else {
          setVerifyResult({
            status: 'error',
            code: json.code || 'INVALID_TOKEN',
            message: json.message || 'Verification failed. The link may be invalid or expired.',
          })
        }
      } catch {
        if (!cancelled) {
          setVerifyResult({
            status: 'error',
            message: 'Network error while verifying email. Please try again.',
          })
        }
      } finally {
        if (!cancelled) setVerifying(false)
      }
    }

    performVerification()
    return () => {
      cancelled = true
    }
  }, [tokenParam, authToken])

  // Countdown timer for resend cooldown
  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  const handleResend = async (e) => {
    e.preventDefault()
    setResendMessage(null)

    const targetEmail = (user?.email || emailInput).trim().toLowerCase()
    if (!authToken && !targetEmail) {
      setResendMessage({ type: 'error', text: 'Please enter your registered email address.' })
      return
    }

    setResending(true)
    try {
      const headers = { 'Content-Type': 'application/json' }
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`
      }

      const res = await fetch('/api/auth/resend-verification', {
        method: 'POST',
        headers,
        body: JSON.stringify(authToken ? {} : { email: targetEmail }),
      })

      const json = await res.json()

      if (res.status === 429) {
        if (json.retryAfterSeconds) {
          setCooldown(json.retryAfterSeconds)
        }
        setResendMessage({
          type: 'error',
          text: json.message || 'Please wait before requesting another email.',
        })
        return
      }

      if (!res.ok) {
        setResendMessage({
          type: 'error',
          text: json.message || 'Could not send verification email.',
        })
        return
      }

      if (json.cooldownSeconds) {
        setCooldown(json.cooldownSeconds)
      }
      setResendMessage({
        type: 'success',
        text: json.message || 'Verification email sent! Please check your inbox.',
      })
    } catch {
      setResendMessage({
        type: 'error',
        text: 'Network error while sending verification email.',
      })
    } finally {
      setResending(false)
    }
  }

  return (
    <div className="min-h-[calc(100vh-220px)] flex items-center justify-center py-8 px-4">
      <div className="max-w-lg w-full bg-[#0f1724] border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6">
        {/* Header Icon */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            {verifying ? (
              <Loader2 className="w-6 h-6 animate-spin" />
            ) : verifyResult?.status === 'success' ? (
              <CheckCircle2 className="w-6 h-6 text-emerald-400" />
            ) : verifyResult?.status === 'error' ? (
              <AlertCircle className="w-6 h-6 text-red-400" />
            ) : (
              <Mail className="w-6 h-6 text-emerald-400" />
            )}
          </div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight">
            Email Verification
          </h1>
          <p className="text-xs sm:text-sm text-slate-400">
            Verify your email address to enable turf slot bookings on Book My Slot.
          </p>
        </div>

        {/* Status Feedback */}
        {verifying && (
          <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 text-center text-sm text-slate-300 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
            <span>Verifying your token securely...</span>
          </div>
        )}

        {verifyResult?.status === 'success' && (
          <div className="p-5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 space-y-4 text-center">
            <div className="flex items-center justify-center gap-2 text-emerald-300 font-bold text-sm sm:text-base">
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
              <span>{verifyResult.message}</span>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <Link
                to="/turfs"
                className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm transition-all flex items-center justify-center gap-1.5"
              >
                <span>Explore &amp; Book Turfs</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              {!user && (
                <Link
                  to="/login"
                  className="flex-1 py-2.5 px-4 rounded-xl bg-slate-900 border border-slate-700 hover:border-slate-600 text-slate-200 font-semibold text-xs sm:text-sm transition-all text-center"
                >
                  Sign In
                </Link>
              )}
            </div>
          </div>
        )}

        {verifyResult?.status === 'error' && (
          <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/25 text-red-300 text-xs sm:text-sm flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-red-200">Verification Failed</div>
              <p className="mt-0.5 text-red-300/90">{verifyResult.message}</p>
            </div>
          </div>
        )}

        {/* Resend Verification Form (shown unless verification just succeeded) */}
        {verifyResult?.status !== 'success' && (
          <form onSubmit={handleResend} className="space-y-4 pt-2 border-t border-slate-800/80">
            <div>
              <h2 className="text-sm font-bold text-white mb-1">
                Need a new verification link?
              </h2>
              <p className="text-xs text-slate-400">
                Enter your registered customer email address to receive a fresh verification link (valid for 30 minutes).
              </p>
            </div>

            {!user && (
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                  Customer Email
                </label>
                <input
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#05080f] border border-slate-800 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                />
              </div>
            )}

            {user && (
              <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 text-xs text-slate-300 flex items-center justify-between">
                <span>Account Email:</span>
                <span className="font-semibold text-white">{user.email}</span>
              </div>
            )}

            {resendMessage && (
              <div
                className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                  resendMessage.type === 'success'
                    ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                    : 'bg-red-500/10 border-red-500/25 text-red-300'
                }`}
              >
                {resendMessage.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
                )}
                <span>{resendMessage.text}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={resending || cooldown > 0}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-400 text-slate-950 font-bold text-xs sm:text-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
            >
              {resending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Sending Verification Email...</span>
                </>
              ) : cooldown > 0 ? (
                <span>Resend available in {cooldown}s</span>
              ) : (
                <>
                  <RefreshCw className="w-4 h-4" />
                  <span>Resend Verification Email</span>
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
