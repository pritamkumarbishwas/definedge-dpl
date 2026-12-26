import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'

import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { ErrorState } from '@/components/ui/error-state'
import { Skeleton } from '@/components/ui/skeleton'
import { getServices, type MatchListItem } from '@/services'

import { MatchCard } from './match-card'

export function HomePage() {
  const {
    data: matches,
    isPending,
    error,
    refetch,
  } = useQuery({
    queryKey: ['matches'],
    queryFn: () => getServices().matches.list(),
  })

  const all = matches ?? []
  const live = all.filter(
    (entry) =>
      entry.match.status === 'live' || entry.match.status === 'innings-break',
  )
  const upcoming = all.filter(
    (entry) =>
      entry.match.status === 'scheduled' || entry.match.status === 'toss-done',
  )
  const results = all.filter((entry) => entry.match.status === 'completed')

  return (
    <div className="flex flex-col gap-10">
      <Hero />

      {isPending ? (
        <MatchGridSkeleton />
      ) : error ? (
        <ErrorState
          message={
            error instanceof Error ? error.message : 'Could not load matches.'
          }
          onRetry={() => refetch()}
        />
      ) : (
        <>
          <MatchSection
            title="Live now"
            matches={live}
            liveBadge
            emptyTitle="No matches are live"
            emptyDescription="Live scores will appear here as soon as play begins."
          />
          <MatchSection
            title="Upcoming fixtures"
            matches={upcoming}
            emptyTitle="No upcoming fixtures"
            emptyDescription="New fixtures will show up here once they are scheduled."
          />
          <MatchSection
            title="Recent results"
            matches={results}
            emptyTitle="No recent results"
            emptyDescription="Completed match scores will appear here."
          />
        </>
      )}
    </div>
  )
}

function Hero() {
  return (
    <section className="flex flex-col items-start gap-4 rounded-card border border-border bg-surface p-8 sm:p-10">
      <h1 className="text-title font-semibold text-foreground">
        Club cricket, live.
      </h1>
      <p className="max-w-2xl text-body text-muted">
        Follow every ball across your club&apos;s matches — live scores,
        upcoming fixtures and recent results, all in one place.
      </p>
      <Link
        to="/login"
        className={buttonVariants({ variant: 'primary', size: 'lg' })}
      >
        Sign in
      </Link>
    </section>
  )
}

function MatchSection({
  title,
  matches,
  liveBadge = false,
  emptyTitle,
  emptyDescription,
}: {
  title: string
  matches: MatchListItem[]
  liveBadge?: boolean
  emptyTitle: string
  emptyDescription?: string
}) {
  const headingId = title.toLowerCase().replace(/[^a-z0-9]+/g, '-')

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <h2
          id={headingId}
          className="text-section-title font-semibold text-foreground"
        >
          {title}
        </h2>
        {liveBadge && matches.length > 0 ? (
          <Badge variant="live">{matches.length}</Badge>
        ) : null}
      </div>

      {matches.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {matches.map((entry) => (
            <MatchCard key={entry.match.id} entry={entry} />
          ))}
        </div>
      )}
    </section>
  )
}

function MatchGridSkeleton() {
  return (
    <div className="flex flex-col gap-10">
      {[0, 1].map((section) => (
        <div key={section} className="flex flex-col gap-4">
          <Skeleton className="h-5 w-40" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((card) => (
              <Skeleton key={card} className="h-40 w-full" />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
