import { useQuery } from '@tanstack/react-query'
import {
  Activity,
  Settings,
  Swords,
  Trophy,
  UserCheck,
  UserPlus,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useMemo } from 'react'
import { useNavigate } from 'react-router'

import { Button } from '@/components/ui/button'
import { formatRelativeTime } from '@/lib/date'
import { getServices } from '@/services'
import type { ActivityEntityType } from '@/types/domain'

import { DashboardSection } from './dashboard-section'

const ENTITY_META: Record<
  ActivityEntityType,
  { label: string; icon: LucideIcon }
> = {
  match: { label: 'Match', icon: Swords },
  team: { label: 'Team', icon: Users },
  player: { label: 'Player', icon: UserRound },
  tournament: { label: 'Tournament', icon: Trophy },
  claim: { label: 'Claim', icon: UserPlus },
  scorer: { label: 'Scorer', icon: UserCheck },
  settings: { label: 'Settings', icon: Settings },
}

function splitAction(action: string): { entity: string; verb: string } {
  const [entity, ...rest] = action.split('.')
  const verb = rest.join(' ').replace(/_/g, ' ')
  return {
    entity: entity.charAt(0).toUpperCase() + entity.slice(1),
    verb: verb.charAt(0).toUpperCase() + verb.slice(1),
  }
}

function activityRoute(
  entityType: ActivityEntityType,
  entityId: string | undefined,
): string | null {
  if (!entityId) return null
  switch (entityType) {
    case 'match':
      return `/app/matches/${entityId}`
    case 'team':
      return `/app/teams/${entityId}`
    case 'player':
      return `/app/players/${entityId}`
    case 'tournament':
      return `/app/tournaments/${entityId}`
    default:
      return null
  }
}

export function ActivityFeedCard() {
  const navigate = useNavigate()
  const {
    data: entries,
    isPending,
    error,
    refetch,
  } = useQuery({
    queryKey: ['activity'],
    queryFn: () => getServices().activity.list(),
  })
  const { data: users } = useQuery({
    queryKey: ['users'],
    queryFn: () => getServices().users.list(),
  })

  const userNames = useMemo(
    () => new Map((users ?? []).map((user) => [user.id, user.name])),
    [users],
  )
  const recent = (entries ?? []).slice(0, 10)

  return (
    <DashboardSection
      title="Activity"
      icon={<Activity className="size-4" />}
      isLoading={isPending}
      error={error}
      onRetry={() => refetch()}
      isEmpty={recent.length === 0}
      emptyTitle="No activity yet"
      emptyDescription="Recent changes across your clubs will show up here."
      action={
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/app/activity')}
        >
          View all
        </Button>
      }
      skeletonCount={5}
      contentClassName="p-2"
    >
      <ul className="flex flex-col gap-0.5">
        {recent.map((entry) => {
          const meta = ENTITY_META[entry.entityType]
          const actor = entry.actorUserId
            ? (userNames.get(entry.actorUserId) ?? 'Someone')
            : 'System'
          const { verb } = splitAction(entry.action)
          const Icon = meta.icon
          const route = activityRoute(entry.entityType, entry.entityId)
          return (
            <li key={entry.id}>
              <button
                type="button"
                onClick={() => navigate(route ?? '/app/activity')}
                className="flex w-full items-start gap-2.5 rounded-control p-2 text-left transition-colors hover:bg-primary-tint/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span
                  className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-control bg-divider text-muted"
                  aria-hidden="true"
                >
                  <Icon className="size-3.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-caption text-foreground">
                    <span className="font-semibold">{actor}</span>{' '}
                    {verb.toLowerCase()} a {meta.label.toLowerCase()}
                    {entry.entityLabel ? (
                      <span className="font-medium"> {entry.entityLabel}</span>
                    ) : null}
                  </span>
                  <span className="mt-0.5 block text-caption text-muted">
                    {formatRelativeTime(entry.createdAt)}
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </DashboardSection>
  )
}
