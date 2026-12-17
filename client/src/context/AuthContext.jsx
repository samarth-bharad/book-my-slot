import { createContext, useContext, useState, useEffect, useCallback } from 'react'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [token, setToken] = useState(() => localStorage.getItem('bms_token') || null)
  const [loading, setLoading] = useState(true)
  const [authError, setAuthError] = useState(null)

  const loadUserProfile = useCallback(async (activeToken = token) => {
    if (!activeToken) {
      setUser(null)
      setLoading(false)
      return null
    }

    try {
      const response = await fetch('/api/auth/me', {
        headers: {
          Authorization: `Bearer ${activeToken}`,
        },
      })

      if (response.ok) {
        const data = await response.json()
        setUser(data.user)
        setAuthError(null)
        return data.user
      } else {
        // Token is invalid or expired
        console.warn('[Auth] Stored token is invalid or expired. Clearing session.')
        localStorage.removeItem('bms_token')
        setToken(null)
        setUser(null)
        return null
      }
    } catch (err) {
      console.error('[Auth] Error verifying user session:', err)
      // Keep token on network error to allow retry
      return null
    } finally {
      setLoading(false)
    }
  }, [token])

  // Fetch current user profile whenever token changes
  useEffect(() => {
    loadUserProfile(token)
  }, [token, loadUserProfile])

  /**
   * User Login
   */
  const login = async (email, password) => {
    setAuthError(null)
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password }),
    })

    const data = await response.json()

    if (!response.ok) {
      const errorMsg = data.message || 'Login failed. Please check your credentials.'
      setAuthError(errorMsg)
      throw new Error(errorMsg)
    }

    // Save token and state
    localStorage.setItem('bms_token', data.token)
    setToken(data.token)
    setUser(data.user)
    return data.user
  }

  /**
   * User Registration (Customer or Turf Owner)
   * Note: Role is strictly restricted to 'customer' or 'owner'
   */
  const register = async (userData) => {
    setAuthError(null)

    // Ensure role is never set to admin
    if (userData.role === 'admin') {
      throw new Error('Admin registration is not allowed.')
    }

    const response = await fetch('/api/auth/register', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(userData),
    })

    const data = await response.json()

    if (!response.ok) {
      const errorMsg = data.message || 'Registration failed. Please check your details.'
      setAuthError(errorMsg)
      const err = new Error(errorMsg)
      err.field = data.field
      throw err
    }

    // Auto-login upon registration
    if (data.token) {
      localStorage.setItem('bms_token', data.token)
      setToken(data.token)
      setUser(data.user)
    }

    return data
  }

  /**
   * User Logout
   */
  const logout = () => {
    localStorage.removeItem('bms_token')
    setToken(null)
    setUser(null)
    setAuthError(null)
  }

  const value = {
    user,
    token,
    loading,
    authError,
    isAuthenticated: Boolean(user && token),
    login,
    register,
    logout,
    refreshUser: () => loadUserProfile(token),
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
