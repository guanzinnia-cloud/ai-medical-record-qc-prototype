import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { authService } from '../services/authService'
import type { AuthSession, EmbedParams, PermissionCode } from '../types'

interface AuthContextValue {
  session: AuthSession | null
  loading: boolean
  error: string | null
  refresh: () => void
  loginWithIdToken: (identity: string, etoken: string) => Promise<AuthSession>
  completeSso: (ticket: string | null) => Promise<AuthSession>
  embedLogin: (params: EmbedParams) => Promise<AuthSession>
  logout: () => void
  clearError: () => void
  can: (permission: PermissionCode) => boolean
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(() => authService.getSession())
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(() => {
    setSession(authService.getSession())
  }, [])

  useEffect(() => {
    const timer = window.setInterval(() => {
      const current = authService.getSession()
      if (!current && session) {
        setSession(null)
      }
    }, 30_000)
    return () => window.clearInterval(timer)
  }, [session])

  useEffect(() => {
    const syncAcrossTabs = (event: StorageEvent) => {
      if (!event.key?.startsWith('qc_')) return
      if (event.key.includes('message')) {
        window.dispatchEvent(new CustomEvent('qc:messages-changed'))
        window.dispatchEvent(new Event('qc:patients-changed'))
      } else if (event.key.includes('task')) {
        window.dispatchEvent(new Event('qc:tasks-changed'))
        window.dispatchEvent(new Event('qc:patients-changed'))
      } else if (event.key.includes('patient')) {
        window.dispatchEvent(new Event('qc:patients-changed'))
      } else if (event.key.includes('scheduled')) {
        window.dispatchEvent(new Event('qc:scheduled-runs-changed'))
      } else if (event.key.includes('role')) {
        window.dispatchEvent(new Event('qc:roles-changed'))
      } else if (event.key.includes('user')) {
        window.dispatchEvent(new Event('qc:users-changed'))
      } else if (event.key.includes('rule')) {
        window.dispatchEvent(new CustomEvent('qc:rules-changed'))
      }
    }
    window.addEventListener('storage', syncAcrossTabs)
    return () => window.removeEventListener('storage', syncAcrossTabs)
  }, [])

  useEffect(() => {
    const refreshForRoles = () => setSession(authService.getSession())
    window.addEventListener('qc:roles-changed', refreshForRoles)
    window.addEventListener('qc:users-changed', refreshForRoles)
    return () => {
      window.removeEventListener('qc:roles-changed', refreshForRoles)
      window.removeEventListener('qc:users-changed', refreshForRoles)
    }
  }, [])

  const loginWithIdToken = useCallback(async (identity: string, etoken: string) => {
    setLoading(true)
    setError(null)
    try {
      const next = await authService.loginWithIdToken(identity, etoken)
      setSession(next)
      return next
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : '登录失败，请重新认证'
      setError(message)
      throw reason
    } finally {
      setLoading(false)
    }
  }, [])

  const completeSso = useCallback(async (ticket: string | null) => {
    setLoading(true)
    setError(null)
    try {
      const next = await authService.completeSso(ticket)
      setSession(next)
      return next
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : '认证失败，请重新登录'
      setError(message)
      throw reason
    } finally {
      setLoading(false)
    }
  }, [])

  const embedLogin = useCallback(async (params: EmbedParams) => {
    setLoading(true)
    setError(null)
    try {
      const next = await authService.embedLogin(params)
      setSession(next)
      return next
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : '嵌入入口校验失败'
      setError(message)
      throw reason
    } finally {
      setLoading(false)
    }
  }, [])

  const logout = useCallback(() => {
    authService.logout()
    setSession(null)
    setError(null)
  }, [])

  const can = useCallback(
    (permission: PermissionCode) => Boolean(session?.permissions.includes(permission)),
    [session],
  )

  const value = useMemo(
    () => ({
      session,
      loading,
      error,
      refresh,
      loginWithIdToken,
      completeSso,
      embedLogin,
      logout,
      clearError: () => setError(null),
      can,
    }),
    [session, loading, error, refresh, loginWithIdToken, completeSso, embedLogin, logout, can],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider')
  return context
}

interface ToastItem {
  id: number
  message: string
}

const ToastContext = createContext<{ push: (message: string) => void } | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])

  const push = useCallback((message: string) => {
    const id = Date.now() + Math.random()
    setItems((current) => [...current, { id, message }])
    window.setTimeout(() => {
      setItems((current) => current.filter((item) => item.id !== id))
    }, 2600)
  }, [])

  return (
    <ToastContext.Provider value={{ push }}>
      {children}
      <div className="toast-stack" aria-live="polite">
        {items.map((item) => (
          <div className="toast" key={item.id}>
            {item.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast must be used within ToastProvider')
  return context
}
