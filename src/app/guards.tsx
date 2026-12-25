import type { ReactNode } from 'react'
import { Navigate } from 'react-router'

import { useAuth } from '@/features/auth/auth-context'

/**
 * Blocks rendering of its children until the persisted session has resolved.
 * Unauthenticated visitors are sent to the sign-in page.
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
    return <Navigate to="/sign-in" replace />
  }

  return <>{children}</>
}
