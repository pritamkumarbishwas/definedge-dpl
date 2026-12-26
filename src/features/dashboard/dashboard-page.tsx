import { useQueryClient } from '@tanstack/react-query'
import { Plus, Trophy, UserRound, Users } from 'lucide-react'
import { useCallback, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Select, type SelectOption } from '@/components/ui/select'
import { MatchFormDialog } from '@/features/matches/match-form-dialog'
import { PlayerFormDialog } from '@/features/players/player-form-dialog'
import { TeamFormDialog } from '@/features/teams/team-form-dialog'
import { TournamentFormDialog } from '@/features/tournaments/tournament-form-dialog'
import type { DashboardRange } from '@/services/types'

import { ActivityFeedCard } from './activity-feed-card'
import { LiveMatchesCard } from './live-matches-card'
import { NeedsAttentionCard } from './needs-attention-card'
import { RecentResultsCard } from './recent-results-card'
import { RunsChartCard } from './runs-chart-card'
import { StatCards } from './stat-cards'
import { TopPerformersCard } from './top-performers-card'
import { UpcomingCard } from './upcoming-card'

type DialogKind = 'match' | 'team' | 'player' | 'tournament'

const RANGE_OPTIONS: SelectOption[] = [
  { value: 'today', label: 'Today' },
  { value: 'last7d', label: 'Last 7 days' },
  { value: 'last30d', label: 'Last 30 days' },
  { value: 'season', label: 'This season' },
]

export function DashboardPage() {
  const queryClient = useQueryClient()
  const [range, setRange] = useState<DashboardRange>('last30d')
  const [createDialog, setCreateDialog] = useState<DialogKind | null>(null)

  const invalidate = useCallback(
    (entityKey: string) => {
      void queryClient.invalidateQueries({ queryKey: [entityKey] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
    [queryClient],
  )

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-title font-semibold text-foreground">
            Dashboard
          </h1>
          <p className="mt-1 text-body text-muted">
            Here&apos;s what&apos;s happening across your clubs.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Select
            label="Date range"
            value={range}
            onValueChange={(value) => setRange(value as DashboardRange)}
            options={RANGE_OPTIONS}
            className="w-44"
          />
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setCreateDialog('match')}>
              <Plus className="size-4" />
              New match
            </Button>
            <Button variant="outline" onClick={() => setCreateDialog('team')}>
              <Users className="size-4" />
              Team
            </Button>
            <Button variant="outline" onClick={() => setCreateDialog('player')}>
              <UserRound className="size-4" />
              Player
            </Button>
            <Button
              variant="outline"
              onClick={() => setCreateDialog('tournament')}
            >
              <Trophy className="size-4" />
              Tournament
            </Button>
          </div>
        </div>
      </header>

      <StatCards range={range} />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-2">
          <LiveMatchesCard />
          <UpcomingCard />
          <RecentResultsCard />
          <TopPerformersCard range={range} />
          <RunsChartCard />
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <NeedsAttentionCard />
          <ActivityFeedCard />
        </div>
      </div>

      <MatchFormDialog
        open={createDialog === 'match'}
        onOpenChange={(open) => setCreateDialog(open ? 'match' : null)}
        onSaved={() => invalidate('matches')}
      />
      <TeamFormDialog
        open={createDialog === 'team'}
        onOpenChange={(open) => setCreateDialog(open ? 'team' : null)}
        onSaved={() => invalidate('teams')}
      />
      <PlayerFormDialog
        open={createDialog === 'player'}
        onOpenChange={(open) => setCreateDialog(open ? 'player' : null)}
        onSaved={() => invalidate('players')}
      />
      <TournamentFormDialog
        open={createDialog === 'tournament'}
        onOpenChange={(open) => setCreateDialog(open ? 'tournament' : null)}
        onSaved={() => invalidate('tournaments')}
      />
    </div>
  )
}
