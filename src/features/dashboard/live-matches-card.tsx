import { useQuery } from '@tanstack/react-query'
import { MapPin, Radio } from 'lucide-react'
import { useNavigate } from 'react-router'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useTimeZone } from '@/features/settings/settings-context'
import { formatMatchStart } from '@/lib/date'
import { getServices, type LiveMatchRow, type ScoringState } from '@/services'

import { DashboardSection } from './dashboard-section'

const SCORING_META: Record<
  ScoringState,
  { label: string; variant: 'success' | 'warning' | 'danger' | 'neutral' }
> = {
  scoring: { label: 'Scoring', variant: 'success' },
  offline: { label: 'Offline', variant: 'warning' },
  'no-scorer': { label: 'No scorer', variant: 'danger' },
  locked: { label: 'Locked', variant: 'neutral' },
}

function scoreLine(row: LiveMatchRow): string {
  return row.scores
    .map((score) => {
      const team = score.teamId === row.teamA.id ? row.teamA : row.teamB
      return `${team.shortName} ${score.runs}/${score.wickets} (${score.overs})`
    })
    .join('   ·   ')
}

function LiveMatchItem({ row }: { row: LiveMatchRow }) {
  const navigate = useNavigate()
  const timeZone = useTimeZone()
  const scoring = SCORING_META[row.scoringState]
  const detailPath = `/app/matches/${row.match.id}`

  return (
    <li className="flex flex-col gap-2.5 py-3.5 first:pt-1 last:pb-1">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <button
            type="button"
            onClick={() => navigate(detailPath)}
            className="truncate text-left font-semibold text-foreground underline-offset-2 hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {row.teamA.name} <span className="font-normal text-muted">vs</span>{' '}
            {row.teamB.name}
          </button>
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-caption text-muted">
            <Badge variant="neutral">{row.match.format}</Badge>
            {row.venueName ? (
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3" aria-hidden="true" />
                {row.venueName}
              </span>
            ) : null}
            <span>{formatMatchStart(row.match.startsAt, timeZone)}</span>
          </div>
        </div>
        <Badge variant={scoring.variant}>{scoring.label}</Badge>
      </div>

      {row.scores.length > 0 ? (
        <div className="text-body font-semibold tabular-nums text-foreground">
          {scoreLine(row)}
        </div>
      ) : null}

      {row.chase ? (
        <p className="text-caption font-medium text-primary">
          {row.chase.teamName} need {row.chase.runsRequired} off{' '}
          {row.chase.ballsRemaining} balls to win
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-caption text-muted">
          {row.scorerName ? `Scorer: ${row.scorerName}` : 'No scorer assigned'}
        </span>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => navigate(detailPath)}
          >
            Open scoring
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => navigate(detailPath)}
          >
            View
          </Button>
        </div>
      </div>
    </li>
  )
}

export function LiveMatchesCard() {
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['dashboard', 'live'],
    queryFn: () => getServices().dashboard.getLiveMatches(),
  })
  const rows = data ?? []

  return (
    <DashboardSection
      title="Live matches"
      icon={<Radio className="size-4" />}
      isLoading={isPending}
      error={error}
      onRetry={() => refetch()}
      isEmpty={rows.length === 0}
      emptyTitle="No matches are live"
      emptyDescription="Live scores appear here as soon as play begins."
      action={
        rows.length > 0 ? (
          <Badge variant="live">{rows.length}</Badge>
        ) : undefined
      }
      skeletonCount={2}
    >
      <ul className="flex flex-col divide-y divide-border">
        {rows.map((row) => (
          <LiveMatchItem key={row.match.id} row={row} />
        ))}
      </ul>
    </DashboardSection>
  )
}
