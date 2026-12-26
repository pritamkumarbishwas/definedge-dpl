import { CalendarDays, MapPin } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import type { MatchListItem } from '@/services'
import type { MatchStatus } from '@/types/domain'

function formatStartsAt(iso: string): string {
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso))
}

export function StatusBadge({ status }: { status: MatchStatus }) {
  switch (status) {
    case 'live':
    case 'innings-break':
      return <Badge variant="live">LIVE</Badge>
    case 'scheduled':
    case 'toss-done':
      return <Badge variant="info">Upcoming</Badge>
    case 'completed':
      return <Badge variant="success">Final</Badge>
    case 'abandoned':
      return <Badge variant="neutral">Abandoned</Badge>
    case 'cancelled':
      return <Badge variant="neutral">Cancelled</Badge>
  }
}

export function MatchCard({
  entry,
  className,
}: {
  entry: MatchListItem
  className?: string
}) {
  const { match, teamA, teamB, venue, scores, result } = entry
  const { status } = match
  const isUpcoming = status === 'scheduled' || status === 'toss-done'
  const hasScores = !!scores && scores.length > 0

  return (
    <Card className={cn('h-full', className)}>
      <CardContent className="flex h-full flex-col gap-3 p-5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-body font-medium text-foreground">
            {teamA.name} <span className="font-normal text-muted">vs</span>{' '}
            {teamB.name}
          </h3>
          <StatusBadge status={status} />
        </div>

        {hasScores ? (
          <div className="flex flex-col gap-1.5">
            {scores?.map((score) => {
              const team = score.teamId === teamA.id ? teamA : teamB
              return (
                <div
                  key={score.inningsId}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="text-caption text-muted">{team.name}</span>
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
        ) : null}

        {result ? (
          <p
            className={
              result.isTie
                ? 'text-caption font-semibold text-muted'
                : 'text-caption font-semibold text-foreground'
            }
          >
            {result.description}
          </p>
        ) : null}

        {isUpcoming ? (
          <p className="flex items-center gap-1.5 text-caption text-muted">
            <CalendarDays className="size-3.5 shrink-0" aria-hidden="true" />
            {formatStartsAt(match.startsAt)}
          </p>
        ) : null}

        <p className="mt-auto flex flex-wrap items-center gap-1.5 text-caption text-muted">
          <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
          <span>
            {venue
              ? `${venue.name}${venue.city ? `, ${venue.city}` : ''}`
              : 'Venue TBC'}
          </span>
          <span aria-hidden="true">·</span>
          <span>{match.format}</span>
        </p>
      </CardContent>
    </Card>
  )
}
