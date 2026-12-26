import { CircleAlert, RotateCcw } from 'lucide-react'
import { Component, type ErrorInfo, type ReactNode } from 'react'
import { useLocation } from 'react-router'

import { Button } from '@/components/ui/button'

interface RouteErrorBoundaryProps {
  children: ReactNode
}

interface RouteErrorBoundaryState {
  error: Error | null
}

/**
 * Catches render crashes from a single routed page so the shell (nav,
 * header) survives and the user can retry or navigate away instead of
 * hitting the app-wide fallback.
 */
export class RouteErrorBoundary extends Component<
  RouteErrorBoundaryProps,
  RouteErrorBoundaryState
> {
  state: RouteErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): RouteErrorBoundaryState {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('CricketHub — page render error:', error, info.componentStack)
  }

  private retry = () => {
    this.setState({ error: null })
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children

    return (
      <div
        role="alert"
        className="flex flex-col items-center gap-4 rounded-card border border-danger/30 bg-surface px-6 py-12 text-center"
      >
        <div className="flex size-12 items-center justify-center rounded-full bg-danger/10 text-danger">
          <CircleAlert className="size-6" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <h2 className="text-section-title font-semibold text-foreground">
            This page hit an unexpected error
          </h2>
          <p className="max-w-prose text-caption text-muted">
            The rest of the app is fine. Try again, or pick another page from
            the navigation.
          </p>
        </div>
        <p className="max-w-full truncate font-mono text-caption text-muted">
          {error.message}
        </p>
        <Button onClick={this.retry}>
          <RotateCcw className="size-4" aria-hidden="true" />
          Try again
        </Button>
      </div>
    )
  }
}

/**
 * Wraps a shell's <Outlet /> so each route gets a fresh boundary; the
 * pathname key remounts it on navigation, clearing stale errors.
 */
export function RouteBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  return <RouteErrorBoundary key={pathname}>{children}</RouteErrorBoundary>
}
