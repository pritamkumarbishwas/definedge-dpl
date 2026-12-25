import { useQuery } from '@tanstack/react-query'

import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { ErrorState } from '@/components/ui/error-state'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/features/auth/auth-context'
import { getServices } from '@/services'

export function DashboardPage() {
  const { session } = useAuth()
  const {
    data: matches,
    isPending,
    error,
    refetch,
  } = useQuery({
    queryKey: ['matches'],
    queryFn: () => getServices().matches.list(),
  })

  const liveMatches = (matches ?? []).filter(
    (entry) => entry.match.status === 'live',
  )
  const firstName = session?.user.name.split(' ')[0] ?? 'there'

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-7">
      <header>
        <h1 className="text-title font-semibold text-foreground">
          Welcome back, {firstName}
        </h1>
        <p className="mt-1 text-body text-muted">
          Here&apos;s what&apos;s happening across your clubs right now.
        </p>
      </header>

      <section aria-labelledby="live-heading" className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <h2
            id="live-heading"
            className="text-section-title font-semibold text-foreground"
          >
            Live now
          </h2>
          {liveMatches.length > 0 ? (
            <Badge variant="live">{liveMatches.length}</Badge>
          ) : null}
        </div>

        {isPending ? (
          <div className="grid gap-3 md:grid-cols-2">
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        ) : error ? (
          <ErrorState
            message={
              error instanceof Error ? error.message : 'Could not load matches.'
            }
            onRetry={() => refetch()}
          />
        ) : liveMatches.length === 0 ? (
          <Card>
            <CardContent className="p-6 text-body text-muted">
              No matches are live right now.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {liveMatches.map(({ match, teamA, teamB, scores }) => (
              <Card key={match.id}>
                <CardContent className="flex flex-col gap-3 p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-body font-medium text-foreground">
                      {teamA.name} vs {teamB.name}
                    </span>
                    <Badge variant="live">LIVE</Badge>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {(scores ?? []).map((score) => {
                      const team = score.teamId === teamA.id ? teamA : teamB
                      return (
                        <div
                          key={score.inningsId}
                          className="flex items-center justify-between gap-2"
                        >
                          <span className="text-caption text-muted">
                            {team.name}
                          </span>
                          <span className="text-body font-semibold tabular-nums text-foreground">
                            {score.runs}/{score.wickets}{' '}
                            <span className="text-caption font-normal text-muted">
                              ({score.overs})
                            </span>
                          </span>
                        </div>
                      )
                    })}
                  </div>
                  <p className="text-caption text-muted">{match.venue}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
