import type { ReactNode } from 'react'

import { Card, CardContent } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { ErrorState } from '@/components/ui/error-state'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

export interface DashboardSectionProps {
  title: string
  icon?: ReactNode
  /** Trailing header slot, e.g. a "View all" link or count badge. */
  action?: ReactNode
  isLoading: boolean
  error: Error | null
  onRetry: () => void
  isEmpty?: boolean
  emptyTitle: string
  emptyDescription?: string
  /** Number of placeholder rows shown while loading. */
  skeletonCount?: number
  className?: string
  contentClassName?: string
  children: ReactNode
}

/**
 * Shared shell for every dashboard panel: a titled header plus per-section
 * loading skeleton, error+retry, empty and content states so one slow or failed
 * query never takes down the whole page.
 */
export function DashboardSection({
  title,
  icon,
  action,
  isLoading,
  error,
  onRetry,
  isEmpty = false,
  emptyTitle,
  emptyDescription,
  skeletonCount = 3,
  className,
  contentClassName,
  children,
}: DashboardSectionProps) {
  const headingId = `dashboard-section-${title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')}`

  let content: ReactNode
  if (isLoading) {
    content = (
      <Card>
        <CardContent
          className={cn('flex flex-col gap-3 p-4', contentClassName)}
          aria-busy="true"
          aria-label={`Loading ${title}`}
        >
          {Array.from({ length: skeletonCount }).map((_, index) => (
            <Skeleton key={index} className="h-14 w-full" />
          ))}
        </CardContent>
      </Card>
    )
  } else if (error) {
    content = (
      <ErrorState
        title={`Could not load ${title.toLowerCase()}`}
        message={
          error instanceof Error ? error.message : 'Please try again later.'
        }
        onRetry={onRetry}
      />
    )
  } else if (isEmpty) {
    content = <EmptyState title={emptyTitle} description={emptyDescription} />
  } else {
    content = (
      <Card>
        <CardContent className={cn('p-4', contentClassName)}>
          {children}
        </CardContent>
      </Card>
    )
  }

  return (
    <section
      aria-labelledby={headingId}
      className={cn('flex flex-col gap-3', className)}
    >
      <div className="flex items-center justify-between gap-2">
        <h2
          id={headingId}
          className="flex items-center gap-2 text-section-title font-semibold text-foreground"
        >
          {icon ? (
            <span className="text-muted" aria-hidden="true">
              {icon}
            </span>
          ) : null}
          {title}
        </h2>
        {action}
      </div>
      {content}
    </section>
  )
}
