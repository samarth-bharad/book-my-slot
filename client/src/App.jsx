import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import Navbar from './components/Navbar'
import Home from './pages/Home'
import Login from './pages/Login'
import Register from './pages/Register'
import TurfList from './pages/TurfList'
import TurfDetails from './pages/TurfDetails'

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <div className="min-h-screen bg-[#080c14] text-slate-100 flex flex-col justify-between font-sans selection:bg-emerald-500 selection:text-slate-950 relative overflow-x-hidden">
          {/* Subtle ambient background glow */}
          <div className="pointer-events-none fixed inset-0 overflow-hidden">
            <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[650px] h-[350px] bg-emerald-500/5 blur-[120px] rounded-full"></div>
            <div className="absolute top-[600px] -right-40 w-[450px] h-[350px] bg-teal-500/5 blur-[140px] rounded-full"></div>
          </div>

          {/* Navigation Bar */}
          <Navbar />

          {/* Main Content */}
          <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 relative z-10">
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/turfs" element={<TurfList />} />
              <Route path="/turfs/:id" element={<TurfDetails />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>

          {/* Footer */}
          <footer className="w-full bg-[#06090f] border-t border-slate-800/80 py-8 relative z-10 text-xs text-slate-400">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <div className="w-6 h-6 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-xs border border-emerald-500/30">
                  B
                </div>
                <span className="font-semibold text-slate-300">Book My Slot</span>
                <span className="text-slate-400">•</span>
                <span className="text-slate-400">PlayMapJS Sports Turf Booking Engine</span>
              </div>
              <div className="flex items-center gap-6 text-slate-400">
                <span>© 2026 All rights reserved</span>
                <span>•</span>
                <span className="flex items-center gap-1.5 text-emerald-400 font-mono">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                  MySQL &amp; Express Connected
                </span>
              </div>
            </div>
          </footer>
        </div>
      </AuthProvider>
    </BrowserRouter>
  )
}
