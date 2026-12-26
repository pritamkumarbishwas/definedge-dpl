import { Skeleton } from '@/components/ui/skeleton'

/**
 * Suspense fallback shown while a lazily loaded route chunk is fetched.
 * Rendered inside the shell chrome so the sidebar/header stay interactive.
 */
export function RouteFallback() {
  return (
    <div
      className="flex flex-col gap-4 py-2"
      role="status"
      aria-label="Loading page"
    >
      <Skeleton className="h-9 w-56" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  )
}
