import { useQuery } from '@tanstack/react-query'
import {
  Activity,
  BarChart3,
  CalendarClock,
  Shield,
  Target,
  TrendingUp,
  Trophy,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useNavigate } from 'react-router'

import { ErrorState } from '@/components/ui/error-state'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { getServices, type DashboardRange, type StatCard } from '@/services'

const CARD_ICONS: Record<string, LucideIcon> = {
  live: Activity,
  upcoming: CalendarClock,
  played: Trophy,
  teams: Shield,
  players: Users,
  runs: TrendingUp,
  wickets: Target,
  avg: BarChart3,
}

function DeltaChip({
  delta,
  deltaLabel,
}: {
  delta?: number
  deltaLabel?: string
}) {
  if (delta == null) return null
  const tone = delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat'
  const sign = delta > 0 ? '+' : ''
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-caption',
        tone === 'up' && 'bg-success/15 text-success',
        tone === 'down' && 'bg-danger/15 text-danger',
        tone === 'flat' && 'bg-divider text-muted',
      )}
    >
      <span className="font-semibold tabular-nums">
        {sign}
        {delta}
      </span>
      {deltaLabel ? (
        <span className="font-normal opacity-80"> {deltaLabel}</span>
      ) : null}
    </span>
  )
}

function StatCardItem({ card }: { card: StatCard }) {
  const navigate = useNavigate()
  const Icon = CARD_ICONS[card.key]

  const inner = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-caption font-medium text-muted">
          {card.label}
        </span>
        {Icon ? (
          <Icon className="size-4 text-muted" aria-hidden="true" />
        ) : null}
      </div>
      <div className="mt-2 text-stat font-semibold leading-tight tabular-nums text-foreground">
        {card.value}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
        <DeltaChip delta={card.delta} deltaLabel={card.deltaLabel} />
        {card.hint ? (
          <span className="text-caption text-muted">{card.hint}</span>
        ) : null}
      </div>
    </>
  )

  const baseClass =
    'rounded-card border border-border bg-surface p-5 text-left transition-colors'

  if (card.to) {
    const to = card.to
    return (
      <button
        type="button"
        onClick={() => navigate(to)}
        aria-label={`${card.label}: ${card.value}. View details.`}
        className={cn(
          baseClass,
          'hover:border-primary/50 hover:bg-primary-tint/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
        )}
      >
        {inner}
      </button>
    )
  }
  return <div className={baseClass}>{inner}</div>
}

export function StatCards({ range }: { range: DashboardRange }) {
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['dashboard', 'stats', range],
    queryFn: () => getServices().dashboard.getStats(range),
  })

  if (isPending) {
    return (
      <div
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
        aria-busy="true"
        aria-label="Loading dashboard stats"
      >
        {Array.from({ length: 8 }).map((_, index) => (
          <Skeleton key={index} className="h-28" />
        ))}
      </div>
    )
  }

  if (error) {
    return (
      <ErrorState
        title="Could not load stats"
        message={
          error instanceof Error ? error.message : 'Please try again later.'
        }
        onRetry={() => refetch()}
      />
    )
  }

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {(data ?? []).map((card) => (
        <StatCardItem key={card.key} card={card} />
      ))}
    </div>
  )
}
