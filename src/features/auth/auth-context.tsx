import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

import {
  getServices,
  type AuthSession,
  type CreateAccountInput,
  type ServiceBundle,
  type SignInInput,
} from '@/services'

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated'

export interface AuthContextValue {
  status: AuthStatus
  session: AuthSession | null
  signIn: (input: SignInInput) => Promise<void>
  createAccount: (input: CreateAccountInput) => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export interface AuthProviderProps {
  children: ReactNode
  /** Injectable for tests; defaults to the shared demo bundle. */
  services?: ServiceBundle
}

export function AuthProvider({
  children,
  services = getServices(),
}: AuthProviderProps) {
  const [session, setSession] = useState<AuthSession | null>(null)
  const [status, setStatus] = useState<AuthStatus>('loading')

  useEffect(() => {
    let cancelled = false
    services.auth
      .getSession()
      .then((restored) => {
        if (cancelled) return
        setSession(restored)
        setStatus(restored ? 'authenticated' : 'unauthenticated')
      })
      .catch(() => {
        if (!cancelled) setStatus('unauthenticated')
      })
    return () => {
      cancelled = true
    }
  }, [services])

  const signIn = useCallback(
    async (input: SignInInput) => {
      const next = await services.auth.signIn(input)
      setSession(next)
      setStatus('authenticated')
    },
    [services],
  )

  const createAccount = useCallback(
    async (input: CreateAccountInput) => {
      const next = await services.auth.createAccount(input)
      setSession(next)
      setStatus('authenticated')
    },
    [services],
  )

  const signOut = useCallback(async () => {
    await services.auth.signOut()
    setSession(null)
    setStatus('unauthenticated')
  }, [services])

  const value = useMemo(
    () => ({ status, session, signIn, createAccount, signOut }),
    [status, session, signIn, createAccount, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
