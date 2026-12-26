import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, MapPin } from 'lucide-react'
import { Link, useParams } from 'react-router'

import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { ErrorState } from '@/components/ui/error-state'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/components/ui/toast'
import { formatDate, formatRelativeTime } from '@/lib/date'
import { useTimeZone } from '@/features/settings/settings-context'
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
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const timeZone = useTimeZone()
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

  const { data: claims } = useQuery({
    queryKey: ['claims', { status: 'pending' }],
    queryFn: () => getServices().claims.list({ status: 'pending' }),
    enabled: Boolean(teamId),
  })
  const pendingClaims = (claims ?? []).filter(
    (claim) => claim.teamId === teamId,
  )

  const decideMutation = useMutation({
    mutationFn: ({
      claimId,
      decision,
    }: {
      claimId: string
      decision: 'approved' | 'declined'
    }) => getServices().claims.decide(claimId, decision),
    onSuccess: (claim) => {
      void queryClient.invalidateQueries({ queryKey: ['team', teamId] })
      void queryClient.invalidateQueries({ queryKey: ['claims'] })
      void queryClient.invalidateQueries({ queryKey: ['notifications'] })
      void queryClient.invalidateQueries({ queryKey: ['players'] })
      toast({
        title:
          claim.status === 'approved' ? 'Claim approved' : 'Claim declined',
        description:
          claim.status === 'approved'
            ? 'The player was added to the squad.'
            : 'The request was declined.',
        variant: claim.status === 'approved' ? 'success' : 'default',
      })
    },
    onError: (err) => {
      toast({
        title: 'Could not update claim',
        description: err instanceof Error ? err.message : undefined,
        variant: 'danger',
      })
    },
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
                photoUrl={team.photoUrl}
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

          <section
            aria-labelledby="claims-heading"
            className="flex flex-col gap-3"
          >
            <div className="flex items-baseline gap-2">
              <h2
                id="claims-heading"
                className="text-section-title font-semibold text-foreground"
              >
                Squad claims
              </h2>
              {pendingClaims.length > 0 ? (
                <Badge variant="info">{pendingClaims.length}</Badge>
              ) : null}
            </div>

            {pendingClaims.length === 0 ? (
              <p className="text-caption text-muted">
                No pending requests to join this squad.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {pendingClaims.map((claim) => (
                  <li
                    key={claim.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-border bg-surface px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-body font-medium text-foreground">
                        {claim.playerName}
                      </p>
                      {claim.message ? (
                        <p className="mt-0.5 text-caption text-muted">
                          “{claim.message}”
                        </p>
                      ) : null}
                      <p className="mt-0.5 text-caption text-muted">
                        Requested {formatRelativeTime(claim.createdAt)} ·{' '}
                        {formatDate(claim.createdAt, timeZone)}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <Button
                        size="sm"
                        disabled={decideMutation.isPending}
                        onClick={() =>
                          decideMutation.mutate({
                            claimId: claim.id,
                            decision: 'approved',
                          })
                        }
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={decideMutation.isPending}
                        onClick={() =>
                          decideMutation.mutate({
                            claimId: claim.id,
                            decision: 'declined',
                          })
                        }
                      >
                        Decline
                      </Button>
                    </div>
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
