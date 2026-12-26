import { useQuery } from '@tanstack/react-query'
import { Trophy } from 'lucide-react'
import { useNavigate } from 'react-router'

import { Badge } from '@/components/ui/badge'
import { useTimeZone } from '@/features/settings/settings-context'
import { formatDate } from '@/lib/date'
import { getServices, type RecentResultRow } from '@/services'

import { DashboardSection } from './dashboard-section'

function RecentResultItem({ row }: { row: RecentResultRow }) {
  const navigate = useNavigate()
  const timeZone = useTimeZone()

  return (
    <li className="py-3 first:pt-1 last:pb-1">
      <button
        type="button"
        onClick={() => navigate(`/app/matches/${row.match.id}`)}
        className="w-full rounded-control p-1 text-left transition-colors hover:bg-primary-tint/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="truncate font-medium text-foreground">
            {row.teamA.name} <span className="font-normal text-muted">vs</span>{' '}
            {row.teamB.name}
          </span>
          <span className="shrink-0 text-caption text-muted">
            {formatDate(row.match.startsAt, timeZone)}
          </span>
        </div>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <span
            className={
              row.winnerTeamId
                ? 'text-caption font-semibold text-success'
                : 'text-caption font-medium text-muted'
            }
          >
            {row.resultDescription}
          </span>
          {row.potmName ? (
            <span className="inline-flex items-center gap-1 text-caption text-muted">
              <Trophy className="size-3 text-warning" aria-hidden="true" />
              POTM: {row.potmName}
            </span>
          ) : null}
        </div>
      </button>
    </li>
  )
}

export function RecentResultsCard() {
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['dashboard', 'recent-results'],
    queryFn: () => getServices().dashboard.getRecentResults(5),
  })
  const rows = data ?? []

  return (
    <DashboardSection
      title="Recent results"
      icon={<Trophy className="size-4" />}
      isLoading={isPending}
      error={error}
      onRetry={() => refetch()}
      isEmpty={rows.length === 0}
      emptyTitle="No recent results"
      emptyDescription="Completed match results will appear here."
      action={
        rows.length > 0 ? (
          <Badge variant="neutral">{rows.length}</Badge>
        ) : undefined
      }
      skeletonCount={4}
    >
      <ul className="flex flex-col divide-y divide-border">
        {rows.map((row) => (
          <RecentResultItem key={row.match.id} row={row} />
        ))}
      </ul>
    </DashboardSection>
  )
}
