import { useQuery } from '@tanstack/react-query'
import {
  Activity,
  Search,
  Settings,
  Swords,
  Trophy,
  UserCheck,
  UserPlus,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { ErrorState } from '@/components/ui/error-state'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useTimeZone } from '@/features/settings/settings-context'
import { formatDate, formatRelativeTime } from '@/lib/date'
import { cn } from '@/lib/utils'
import { getServices } from '@/services'
import type { ActivityEntityType } from '@/types/domain'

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

const FILTERS: Array<{ value: ActivityEntityType | 'all'; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'match', label: 'Matches' },
  { value: 'team', label: 'Teams' },
  { value: 'player', label: 'Players' },
  { value: 'tournament', label: 'Tournaments' },
  { value: 'claim', label: 'Claims' },
  { value: 'scorer', label: 'Scorers' },
  { value: 'settings', label: 'Settings' },
]

function splitAction(action: string): { entity: string; verb: string } {
  const [entity, ...rest] = action.split('.')
  const verb = rest.join(' ').replace(/_/g, ' ')
  return {
    entity: entity.charAt(0).toUpperCase() + entity.slice(1),
    verb: verb.charAt(0).toUpperCase() + verb.slice(1),
  }
}

export function ActivityPage() {
  const timeZone = useTimeZone()
  const [filter, setFilter] = useState<ActivityEntityType | 'all'>('all')
  const [query, setQuery] = useState('')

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

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (entries ?? []).filter((entry) => {
      if (filter !== 'all' && entry.entityType !== filter) return false
      if (!q) return true
      const actor = entry.actorUserId
        ? (userNames.get(entry.actorUserId) ?? 'Someone')
        : 'System'
      const { entity, verb } = splitAction(entry.action)
      const haystack =
        `${actor} ${entity} ${verb} ${entry.entityLabel ?? ''}`.toLowerCase()
      return haystack.includes(q)
    })
  }, [entries, filter, query, userNames])

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <header className="flex flex-col gap-1">
        <h1 className="flex items-center gap-2 text-title font-semibold text-foreground">
          <Activity className="size-6" aria-hidden="true" />
          Activity
        </h1>
        <p className="text-body text-muted">
          A running log of every change made across your clubs.
        </p>
      </header>

      <div className="flex flex-col gap-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <Input
            aria-label="Search activity"
            placeholder="Search by person, action or team"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="pl-9"
          />
        </div>

        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label="Filter activity by type"
        >
          {FILTERS.map((item) => {
            const active = filter === item.value
            return (
              <button
                key={item.value}
                type="button"
                onClick={() => setFilter(item.value)}
                aria-pressed={active}
                className={cn(
                  'rounded-full px-3 py-1.5 text-caption font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                  active
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-divider text-muted hover:text-foreground',
                )}
              >
                {item.label}
              </button>
            )
          })}
        </div>
      </div>

      {isPending ? (
        <div
          className="flex flex-col gap-2"
          aria-busy="true"
          aria-label="Loading activity"
        >
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : error ? (
        <ErrorState
          message={
            error instanceof Error ? error.message : 'Could not load activity.'
          }
          onRetry={() => refetch()}
        />
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-body text-muted">
            No activity matches your filters.
          </CardContent>
        </Card>
      ) : (
        <ol className="flex flex-col gap-2" aria-label="Activity entries">
          {filtered.map((entry) => {
            const meta = ENTITY_META[entry.entityType]
            const actor = entry.actorUserId
              ? (userNames.get(entry.actorUserId) ?? 'Someone')
              : 'System'
            const { verb } = splitAction(entry.action)
            const Icon = meta.icon
            return (
              <li key={entry.id}>
                <Card>
                  <CardContent className="flex items-start gap-3 p-4">
                    <span
                      className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-control bg-divider text-muted"
                      aria-hidden="true"
                    >
                      <Icon className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-body text-foreground">
                        <span className="font-semibold">{actor}</span>{' '}
                        {verb.toLowerCase()}{' '}
                        <span className="text-muted">
                          a {meta.label.toLowerCase()}
                        </span>
                        {entry.entityLabel ? (
                          <span className="font-medium">
                            {' '}
                            {entry.entityLabel}
                          </span>
                        ) : null}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <Badge variant="neutral">{meta.label}</Badge>
                        <span className="text-caption text-muted">
                          {formatRelativeTime(entry.createdAt)} ·{' '}
                          {formatDate(entry.createdAt, timeZone)}
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}
