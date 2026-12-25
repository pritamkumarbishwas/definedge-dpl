import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, CalendarDays, Mail, Phone } from 'lucide-react'
import { Link, useParams } from 'react-router'

import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { ErrorState } from '@/components/ui/error-state'
import { Skeleton } from '@/components/ui/skeleton'
import { TeamAvatar } from '@/features/teams/team-avatar'
import { cn } from '@/lib/utils'
import { getServices } from '@/services'
import type { PlayerRole } from '@/types/domain'

import { PlayerAvatar } from './player-avatar'

const ROLE_LABEL: Record<PlayerRole, string> = {
  batter: 'Batter',
  bowler: 'Bowler',
  'all-rounder': 'All-rounder',
  'wicket-keeper': 'Wicket-keeper',
}

function battingLabel(battingStyle?: 'right-hand' | 'left-hand'): string {
  if (!battingStyle) return 'Not on file'
  return `${battingStyle === 'right-hand' ? 'Right' : 'Left'}-hand bat`
}

function bowlingLabel(bowlingStyle?: string): string {
  if (!bowlingStyle) return 'Not on file'
  return bowlingStyle.charAt(0).toUpperCase() + bowlingStyle.slice(1)
}

function formatJoined(iso: string): string {
  return new Intl.DateTimeFormat(undefined, {
    month: 'long',
    year: 'numeric',
  }).format(new Date(iso))
}

export function PlayerDetailPage() {
  const { playerId } = useParams<{ playerId: string }>()
  const {
    data: player,
    isPending,
    error,
    refetch,
  } = useQuery({
    queryKey: ['player', playerId],
    queryFn: () => getServices().players.get(playerId ?? ''),
    enabled: Boolean(playerId),
  })

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <Link
        to="/app/players"
        className={cn(
          buttonVariants({ variant: 'ghost', size: 'sm' }),
          '-ml-2 self-start',
        )}
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to players
      </Link>

      {isPending ? (
        <div
          className="flex flex-col gap-4"
          aria-busy="true"
          aria-label="Loading player"
        >
          <Skeleton className="h-24" />
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-48" />
        </div>
      ) : error ? (
        <ErrorState
          message={
            error instanceof Error ? error.message : 'Could not load player.'
          }
          onRetry={() => refetch()}
        />
      ) : player ? (
        <>
          <Card>
            <CardContent className="flex items-center gap-4 p-5">
              <PlayerAvatar
                name={player.name}
                className="size-14 text-section-title"
              />
              <div className="min-w-0">
                <h1 className="truncate text-title font-semibold text-foreground">
                  {player.name}
                </h1>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <Badge variant="neutral">{ROLE_LABEL[player.role]}</Badge>
                  {player.isMinor ? (
                    <Badge variant="warning">Minor</Badge>
                  ) : null}
                </div>
              </div>
            </CardContent>
          </Card>

          <section
            aria-labelledby="profile-heading"
            className="flex flex-col gap-3"
          >
            <h2
              id="profile-heading"
              className="text-section-title font-semibold text-foreground"
            >
              Profile
            </h2>
            <Card>
              <CardContent className="grid gap-4 p-5 sm:grid-cols-3">
                <div>
                  <p className="text-caption text-muted">Batting</p>
                  <p className="mt-0.5 text-body font-medium text-foreground">
                    {battingLabel(player.battingStyle)}
                  </p>
                </div>
                <div>
                  <p className="text-caption text-muted">Bowling</p>
                  <p className="mt-0.5 text-body font-medium text-foreground">
                    {bowlingLabel(player.bowlingStyle)}
                  </p>
                </div>
                <div>
                  <p className="text-caption text-muted">Registered</p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-body font-medium text-foreground">
                    <CalendarDays
                      className="size-3.5 shrink-0 text-muted"
                      aria-hidden="true"
                    />
                    {formatJoined(player.createdAt)}
                  </p>
                </div>
              </CardContent>
            </Card>
          </section>

          <section
            aria-labelledby="squads-heading"
            className="flex flex-col gap-3"
          >
            <div className="flex items-baseline gap-2">
              <h2
                id="squads-heading"
                className="text-section-title font-semibold text-foreground"
              >
                Squads
              </h2>
              <span className="text-caption text-muted">
                {player.squads.length}{' '}
                {player.squads.length === 1 ? 'team' : 'teams'}
              </span>
            </div>
            {player.squads.length === 0 ? (
              <p className="rounded-control border border-border bg-surface px-4 py-3 text-caption text-muted">
                Not registered with any squad yet.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {player.squads.map((squad) => (
                  <li
                    key={squad.team.id}
                    className="flex items-center justify-between gap-3 rounded-control border border-border bg-surface px-4 py-3"
                  >
                    <Link
                      to={`/app/teams/${squad.team.id}`}
                      className="flex min-w-0 items-center gap-3 rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      <TeamAvatar
                        shortName={squad.team.shortName}
                        color={squad.team.color}
                        className="size-9 text-caption"
                      />
                      <span className="truncate text-body font-medium text-foreground hover:underline">
                        {squad.team.name}
                      </span>
                    </Link>
                    <span className="flex shrink-0 items-center gap-1.5">
                      {squad.isCaptain ? (
                        <Badge variant="info">Captain</Badge>
                      ) : null}
                      {squad.isKeeper ? (
                        <Badge variant="neutral">Keeper</Badge>
                      ) : null}
                      {squad.squadNumber != null ? (
                        <span className="text-caption tabular-nums text-muted">
                          #{squad.squadNumber}
                        </span>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section
            aria-labelledby="contact-heading"
            className="flex flex-col gap-3"
          >
            <h2
              id="contact-heading"
              className="text-section-title font-semibold text-foreground"
            >
              Contact
            </h2>
            {player.profilePrivate ? (
              <p className="rounded-control border border-border bg-surface px-4 py-3 text-caption text-muted">
                This profile is private — contact details are hidden.
              </p>
            ) : player.email || player.phone ? (
              <ul className="flex flex-col gap-2">
                {player.email ? (
                  <li className="flex items-center gap-2 rounded-control border border-border bg-surface px-4 py-3">
                    <Mail
                      className="size-4 shrink-0 text-muted"
                      aria-hidden="true"
                    />
                    <a
                      href={`mailto:${player.email}`}
                      className="truncate text-body text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      {player.email}
                    </a>
                  </li>
                ) : null}
                {player.phone ? (
                  <li className="flex items-center gap-2 rounded-control border border-border bg-surface px-4 py-3">
                    <Phone
                      className="size-4 shrink-0 text-muted"
                      aria-hidden="true"
                    />
                    <span className="text-body text-foreground">
                      {player.phone}
                    </span>
                  </li>
                ) : null}
              </ul>
            ) : (
              <p className="rounded-control border border-border bg-surface px-4 py-3 text-caption text-muted">
                No contact details on file.
              </p>
            )}
          </section>
        </>
      ) : null}
    </div>
  )
}
