import { useState, useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { MailWarning, RefreshCw, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react'

export default function EmailVerificationBanner() {
  const { user, token, isAuthenticated } = useAuth()
  const location = useLocation()

  const [sending, setSending] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const [cooldown, setCooldown] = useState(0)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  if (
    !isAuthenticated ||
    !user ||
    user.role !== 'customer' ||
    user.email_verified ||
    location.pathname.startsWith('/verify-email')
  ) {
    return null
  }

  const handleResend = async () => {
    setSending(true)
    setFeedback(null)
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

      if (res.status === 429) {
        if (json.retryAfterSeconds) setCooldown(json.retryAfterSeconds)
        setFeedback({ type: 'error', text: json.message })
        return
      }
      if (!res.ok) {
        setFeedback({ type: 'error', text: json.message || 'Failed to send verification email.' })
        return
      }
      if (json.cooldownSeconds) setCooldown(json.cooldownSeconds)
      setFeedback({ type: 'success', text: json.message || 'Verification email sent!' })
    } catch {
      setFeedback({ type: 'error', text: 'Network error while sending email.' })
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="bg-amber-500/10 border-b border-amber-500/25 relative z-40">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="flex items-start sm:items-center gap-2 text-amber-200">
          <MailWarning className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5 sm:mt-0" />
          <div>
            <span className="font-bold text-amber-300">Email Not Verified:</span>{' '}
            <span>
              Please verify <strong className="text-white">{user.email}</strong> to book turf slots.
            </span>
            {feedback && (
              <span
                className={`ml-2 inline-flex items-center gap-1 font-medium ${
                  feedback.type === 'success' ? 'text-emerald-300' : 'text-red-300'
                }`}
              >
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5" />
                )}
                {feedback.text}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={handleResend}
            disabled={sending || cooldown > 0}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-400 text-slate-950 font-bold transition-all cursor-pointer disabled:cursor-not-allowed"
          >
            {sending ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <RefreshCw className="w-3 h-3" />
            )}
            <span>{cooldown > 0 ? `Wait ${cooldown}s` : 'Resend Verification Email'}</span>
          </button>

          <Link
            to="/verify-email"
            className="px-2.5 py-1 rounded-lg border border-amber-500/30 text-amber-300 hover:text-white hover:border-amber-400 transition-colors"
          >
            Verify Page
          </Link>
        </div>
      </div>
    </div>
  )
}
