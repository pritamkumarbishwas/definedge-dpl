import { useQuery } from '@tanstack/react-query'
import {
  ChevronRight,
  ClipboardList,
  CloudOff,
  HeartPulse,
  Trophy,
  UserPlus,
  UserX,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useNavigate } from 'react-router'

import { Badge } from '@/components/ui/badge'
import { getServices, type AttentionItem, type AttentionKind } from '@/services'

import { DashboardSection } from './dashboard-section'

const KIND_ICONS: Record<AttentionKind, LucideIcon> = {
  'xi-missing': ClipboardList,
  'no-scorer': UserX,
  'claim-pending': UserPlus,
  'unsynced-balls': CloudOff,
  'injury-due': HeartPulse,
  'tournament-no-fixtures': Trophy,
  'guest-players': Users,
}

function AttentionRow({ item }: { item: AttentionItem }) {
  const navigate = useNavigate()
  const Icon = KIND_ICONS[item.kind]

  const body = (
    <>
      <span
        className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-control bg-warning/15 text-warning"
        aria-hidden="true"
      >
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="min-w-0 truncate font-medium text-foreground">
            {item.title}
          </span>
          <Badge variant="warning" className="shrink-0">
            {item.count}
          </Badge>
        </span>
        <span className="mt-0.5 block text-caption text-muted">
          {item.description}
        </span>
      </span>
      {item.to ? (
        <ChevronRight
          className="size-4 shrink-0 text-muted"
          aria-hidden="true"
        />
      ) : null}
    </>
  )

  const baseClass =
    'flex items-start gap-3 rounded-control p-2 text-left transition-colors'

  if (item.to) {
    const to = item.to
    return (
      <button
        type="button"
        onClick={() => navigate(to)}
        className={`${baseClass} hover:bg-primary-tint/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary`}
      >
        {body}
      </button>
    )
  }
  return <div className={baseClass}>{body}</div>
}

export function NeedsAttentionCard() {
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['dashboard', 'attention'],
    queryFn: () => getServices().dashboard.getAttention(),
  })
  const items = data ?? []
  const total = items.reduce((sum, item) => sum + item.count, 0)

  return (
    <DashboardSection
      title="Needs attention"
      icon={<ClipboardList className="size-4" />}
      isLoading={isPending}
      error={error}
      onRetry={() => refetch()}
      isEmpty={items.length === 0}
      emptyTitle="All clear"
      emptyDescription="Nothing needs your attention right now."
      action={total > 0 ? <Badge variant="warning">{total}</Badge> : undefined}
      skeletonCount={4}
      contentClassName="p-2"
    >
      <ul className="flex flex-col gap-1">
        {items.map((item) => (
          <AttentionRow key={item.id} item={item} />
        ))}
      </ul>
    </DashboardSection>
  )
}
