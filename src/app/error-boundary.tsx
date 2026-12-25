import { CircleAlert, RotateCcw } from 'lucide-react'
import { Component, type ErrorInfo, type ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { getServices } from '@/services'

interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  error: Error | null
}

/**
 * Last-resort recovery for render crashes that React Query error states and
 * per-page ErrorState components cannot cover. Offers a reload and a
 * best-effort demo-data reset so a corrupted store cannot trap the user in a
 * crash loop.
 */
export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(
      'CricketHub — unrecoverable render error:',
      error,
      info.componentStack,
    )
  }

  private reload = () => {
    window.location.reload()
  }

  private resetDemoData = async () => {
    try {
      await getServices().settings.resetDemoData()
    } catch {
      // Best effort — reload regardless.
    }
    window.location.reload()
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children

    return (
      <div
        role="alert"
        className="flex min-h-svh items-center justify-center bg-background px-6"
      >
        <div className="flex w-full max-w-md flex-col items-center gap-4 rounded-card border border-danger/30 bg-surface px-6 py-12 text-center">
          <div className="flex size-12 items-center justify-center rounded-full bg-danger/10 text-danger">
            <CircleAlert className="size-6" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h1 className="text-section-title font-semibold text-foreground">
              CricketHub hit an unexpected error
            </h1>
            <p className="text-caption text-muted">
              Reloading usually clears it. If the problem persists, resetting
              restores the seeded demo data.
            </p>
          </div>
          <p className="max-w-full truncate font-mono text-caption text-muted">
            {error.message}
          </p>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            <Button onClick={this.reload}>
              <RotateCcw className="size-4" aria-hidden="true" />
              Reload
            </Button>
            <Button variant="outline" onClick={this.resetDemoData}>
              Reset demo data
            </Button>
          </div>
        </div>
      </div>
    )
  }
}
