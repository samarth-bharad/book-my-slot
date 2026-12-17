/**
 * Simple in-memory sliding-window rate limiter middleware.
 * Protects sensitive endpoints (e.g. verification email resend, token verification).
 */
export function createRateLimiter({ windowMs = 15 * 60 * 1000, maxRequests = 10, keyFn, message } = {}) {
  const hits = new Map()

  // Periodic cleanup to avoid unbounded memory growth
  const interval = setInterval(() => {
    const cutoff = Date.now() - windowMs
    for (const [key, timestamps] of hits.entries()) {
      const fresh = timestamps.filter((ts) => ts > cutoff)
      if (fresh.length === 0) {
        hits.delete(key)
      } else {
        hits.set(key, fresh)
      }
    }
  }, Math.min(windowMs, 5 * 60 * 1000))

  if (interval.unref) {
    interval.unref()
  }

  return (req, res, next) => {
    const key = typeof keyFn === 'function' ? keyFn(req) : req.ip || 'unknown'
    const now = Date.now()
    const cutoff = now - windowMs

    const existing = hits.get(key) || []
    const recent = existing.filter((ts) => ts > cutoff)

    if (recent.length >= maxRequests) {
      const oldest = recent[0]
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000))
      return res.status(429).json({
        status: 'error',
        code: 'RATE_LIMITED',
        retryAfterSeconds,
        message:
          message || `Too many requests. Please try again in ${retryAfterSeconds} second(s).`,
      })
    }

    recent.push(now)
    hits.set(key, recent)
    next()
  }
}
