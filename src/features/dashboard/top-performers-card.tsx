import { useQuery } from '@tanstack/react-query'
import { TrendingUp } from 'lucide-react'
import { useState } from 'react'

import { SegmentedTabs } from '@/components/ui/segmented-tabs'
import {
  getServices,
  type DashboardRange,
  type PerformerLeader,
} from '@/services'

import { DashboardSection } from './dashboard-section'

type Metric = 'runs' | 'wickets'

function LeaderRow({
  leader,
  unit,
}: {
  leader: PerformerLeader
  unit: string
}) {
  return (
    <li className="flex items-center gap-3 rounded-control px-2 py-2 transition-colors hover:bg-primary-tint/40">
      <span
        className="flex size-7 shrink-0 items-center justify-center rounded-full bg-divider text-caption font-semibold text-muted"
        aria-hidden="true"
      >
        {leader.rank}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-foreground">
          {leader.playerName}
        </span>
        <span className="block truncate text-caption text-muted">
          {leader.teamName}
        </span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block text-body font-semibold tabular-nums text-foreground">
          {leader.value}
        </span>
        <span className="block text-caption text-muted">
          {leader.matches} {leader.matches === 1 ? 'match' : 'matches'} · {unit}
        </span>
      </span>
    </li>
  )
}

export function TopPerformersCard({ range }: { range: DashboardRange }) {
  const [metric, setMetric] = useState<Metric>('runs')
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['dashboard', 'top-performers', range],
    queryFn: () => getServices().dashboard.getTopPerformers(range),
  })

  const leaders = metric === 'runs' ? (data?.runs ?? []) : (data?.wickets ?? [])
  const isEmpty =
    (data?.runs.length ?? 0) === 0 && (data?.wickets.length ?? 0) === 0

  return (
    <DashboardSection
      title="Top performers"
      icon={<TrendingUp className="size-4" />}
      isLoading={isPending}
      error={error}
      onRetry={() => refetch()}
      isEmpty={isEmpty}
      emptyTitle="No top performers"
      emptyDescription="No scoring data in the selected range."
      skeletonCount={5}
      contentClassName="p-3"
    >
      <div className="flex flex-col gap-3">
        <SegmentedTabs
          value={metric}
          onValueChange={(value) => setMetric(value as Metric)}
          tabs={[
            { value: 'runs', label: 'Runs' },
            { value: 'wickets', label: 'Wickets' },
          ]}
          ariaLabel="Top performers by metric"
        />
        {leaders.length === 0 ? (
          <p className="px-2 py-6 text-center text-caption text-muted">
            No {metric} data in this range.
          </p>
        ) : (
          <ol className="flex flex-col gap-1">
            {leaders.map((leader) => (
              <LeaderRow key={leader.playerId} leader={leader} unit={metric} />
            ))}
          </ol>
        )}
      </div>
    </DashboardSection>
  )
}
