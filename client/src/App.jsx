import { useState, useEffect } from 'react'

function App() {
  const [healthStatus, setHealthStatus] = useState({
    loading: true,
    connected: false,
    data: null,
    error: null,
  })

  const checkHealth = async () => {
    setHealthStatus((prev) => ({ ...prev, loading: true, error: null }))
    try {
      const response = await fetch('/api/health')
      if (!response.ok) {
        throw new Error(`Server returned HTTP ${response.status}`)
      }
      const data = await response.json()
      setHealthStatus({
        loading: false,
        connected: true,
        data,
        error: null,
      })
    } catch (err) {
      setHealthStatus({
        loading: false,
        connected: false,
        data: null,
        error: err.message,
      })
    }
  }

  useEffect(() => {
    checkHealth()
  }, [])

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between p-6 md:p-12 font-sans selection:bg-emerald-500 selection:text-black">
      {/* Top Navigation Bar */}
      <header className="max-w-6xl w-full mx-auto flex items-center justify-between pb-6 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-400 flex items-center justify-center font-black text-slate-950 text-xl shadow-lg shadow-emerald-500/20">
            B
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">Book My Slot</h1>
            <p className="text-xs text-emerald-400 font-mono tracking-wider uppercase">PlayMapJS Platform</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            Phase 1 Active
          </span>
        </div>
      </header>

      {/* Hero Content */}
      <main className="max-w-4xl w-full mx-auto my-12 space-y-8">
        <div className="text-center space-y-4">
          <div className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold bg-slate-900 border border-slate-800 text-slate-300">
            ⚽ Diploma Final-Year Project Rebuild
          </div>
          <h2 className="text-4xl md:text-5xl font-extrabold tracking-tight text-white leading-tight">
            Sports Turf Booking Engine <br className="hidden md:inline" />
            <span className="bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400 bg-clip-text text-transparent">
              powered by PlayMapJS
            </span>
          </h2>
          <p className="text-slate-400 max-w-2xl mx-auto text-base md:text-lg">
            Full-stack turf reservations with OpenStreetMap integration, real-time slot locking, 
            Razorpay payment gateway, and automated email confirmations.
          </p>
        </div>

        {/* Backend Connectivity Status Card */}
        <div className="bg-slate-900/80 backdrop-blur border border-slate-800 rounded-2xl p-6 md:p-8 shadow-2xl">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-6 border-b border-slate-800/80">
            <div>
              <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                <span>Backend API Health Check</span>
                <span className="text-xs font-mono text-slate-400 bg-slate-800 px-2 py-0.5 rounded">
                  /api/health
                </span>
              </h3>
              <p className="text-sm text-slate-400 mt-1">
                Monitors Express.js server status and MySQL connection pool readiness.
              </p>
            </div>
            <button
              onClick={checkHealth}
              disabled={healthStatus.loading}
              className="px-4 py-2 rounded-xl text-sm font-semibold bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 transition-all disabled:opacity-50 cursor-pointer shadow-lg shadow-emerald-500/20"
            >
              {healthStatus.loading ? 'Checking...' : 'Refresh Status'}
            </button>
          </div>

          <div className="mt-6">
            {healthStatus.loading ? (
              <div className="flex items-center gap-3 text-slate-400 text-sm py-4">
                <div className="w-4 h-4 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin"></div>
                Connecting to backend API...
              </div>
            ) : healthStatus.connected ? (
              <div className="space-y-4">
                <div className="flex items-center gap-2.5 text-emerald-400 font-medium text-sm">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-sm shadow-emerald-400"></span>
                  <span>Server Online &amp; Healthy</span>
                </div>
                <div className="bg-slate-950 rounded-xl p-4 font-mono text-xs text-slate-300 border border-slate-800/60 overflow-x-auto">
                  <pre>{JSON.stringify(healthStatus.data, null, 2)}</pre>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center gap-2.5 text-amber-400 font-medium text-sm">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400"></span>
                  <span>Backend Not Reachable</span>
                </div>
                <p className="text-xs text-slate-400">
                  Ensure the Express backend is running on port 5000 (`npm run dev` in the `server` folder). Error: {healthStatus.error}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Phase Architecture Checklist */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-slate-900/50 border border-slate-800/80 rounded-xl p-5 space-y-2">
            <div className="text-emerald-400 text-sm font-bold flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
              Client (Vite + React)
            </div>
            <p className="text-xs text-slate-400">
              Vite bundler configured with Tailwind CSS utility styling and development API proxy.
            </p>
          </div>
          <div className="bg-slate-900/50 border border-slate-800/80 rounded-xl p-5 space-y-2">
            <div className="text-emerald-400 text-sm font-bold flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
              Server (Express + ES Modules)
            </div>
            <p className="text-xs text-slate-400">
              REST server with modular structure, CORS, JSON parsers, and safe health-check endpoint.
            </p>
          </div>
          <div className="bg-slate-900/50 border border-slate-800/80 rounded-xl p-5 space-y-2">
            <div className="text-cyan-400 text-sm font-bold flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-cyan-400"></span>
              Database (MySQL2 Pool)
            </div>
            <p className="text-xs text-slate-400">
              Non-blocking connection pool prepared for Phase 2 migrations without requiring early DB boot.
            </p>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="max-w-6xl w-full mx-auto pt-6 border-t border-slate-800/80 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-400 gap-3">
        <span>© 2026 Book My Slot – PlayMapJS Project</span>
        <span>Built with React, Vite, Tailwind CSS, Express &amp; MySQL</span>
      </footer>
    </div>
  )
}

export default App
