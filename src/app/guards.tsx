import type { ReactNode } from 'react'
import { Navigate } from 'react-router'

import { useAuth } from '@/features/auth/auth-context'

/**
 * Blocks rendering of its children until the persisted session has resolved.
 * Unauthenticated visitors are sent to the login page.
 */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth()

  if (status === 'loading') {
    return (
      <div className="flex min-h-svh items-center justify-center bg-background">
        <p className="text-body text-muted" role="status">
          Loading…
        </p>
      </div>
    )
  }

  if (status === 'unauthenticated') {
    return <Navigate to="/login" replace />
  }

  return <>{children}</>
}

/**
 * The mirror of RequireAuth: signed-in visitors who land on the auth pages
 * go straight to the app. Children render while the session resolves so the
 * login form is never delayed for signed-out visitors.
 */
export function RedirectIfAuthed({ children }: { children: ReactNode }) {
  const { status } = useAuth()

  if (status === 'authenticated') {
    return <Navigate to="/app" replace />
  }

  return <>{children}</>
}
