import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, MapPin } from 'lucide-react'
import { Link, useParams } from 'react-router'

import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { ErrorState } from '@/components/ui/error-state'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { getServices } from '@/services'
import type { Player, PlayerRole } from '@/types/domain'

import { TeamAvatar } from './team-avatar'

const ROLE_LABEL: Record<PlayerRole, string> = {
  batter: 'Batter',
  bowler: 'Bowler',
  'all-rounder': 'All-rounder',
  'wicket-keeper': 'Wicket-keeper',
}

function styleSummary(player: Player): string {
  const parts: string[] = []
  if (player.battingStyle) {
    parts.push(
      `${player.battingStyle === 'right-hand' ? 'Right' : 'Left'}-hand bat`,
    )
  }
  if (player.bowlingStyle) {
    parts.push(
      player.bowlingStyle.charAt(0).toUpperCase() +
        player.bowlingStyle.slice(1),
    )
  }
  return parts.join(' · ')
}

export function TeamDetailPage() {
  const { teamId } = useParams<{ teamId: string }>()
  const {
    data: team,
    isPending,
    error,
    refetch,
  } = useQuery({
    queryKey: ['team', teamId],
    queryFn: () => getServices().teams.get(teamId ?? ''),
    enabled: Boolean(teamId),
  })

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <Link
        to="/app/teams"
        className={cn(
          buttonVariants({ variant: 'ghost', size: 'sm' }),
          '-ml-2 self-start',
        )}
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to teams
      </Link>

      {isPending ? (
        <div
          className="flex flex-col gap-4"
          aria-busy="true"
          aria-label="Loading team"
        >
          <Skeleton className="h-24" />
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-64" />
        </div>
      ) : error ? (
        <ErrorState
          message={
            error instanceof Error ? error.message : 'Could not load team.'
          }
          onRetry={() => refetch()}
        />
      ) : team ? (
        <>
          <Card>
            <CardContent className="flex items-center gap-4 p-5">
              <TeamAvatar
                shortName={team.shortName}
                color={team.color}
                className="size-14 text-section-title"
              />
              <div className="min-w-0">
                <h1 className="truncate text-title font-semibold text-foreground">
                  {team.name}
                </h1>
                <p className="mt-1 flex items-center gap-1.5 text-caption text-muted">
                  <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                  {team.homeVenue ?? 'No home venue'}
                </p>
              </div>
            </CardContent>
          </Card>

          <section
            aria-labelledby="squad-heading"
            className="flex flex-col gap-3"
          >
            <div className="flex items-baseline gap-2">
              <h2
                id="squad-heading"
                className="text-section-title font-semibold text-foreground"
              >
                Squad
              </h2>
              <span className="text-caption text-muted">
                {team.players.length}{' '}
                {team.players.length === 1 ? 'player' : 'players'}
              </span>
            </div>

            {team.players.length === 0 ? (
              <EmptyState
                title="No players"
                description="This squad does not have any players registered yet."
              />
            ) : (
              <ul className="flex flex-col gap-2">
                {team.players.map((player) => (
                  <li
                    key={player.id}
                    className="flex items-center justify-between gap-3 rounded-control border border-border bg-surface px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-body font-medium text-foreground">
                        {player.name}
                      </p>
                      <p className="mt-0.5 truncate text-caption text-muted">
                        {styleSummary(player) || 'No style on file'}
                      </p>
                    </div>
                    <Badge variant="neutral">{ROLE_LABEL[player.role]}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}
    </div>
  )
}
