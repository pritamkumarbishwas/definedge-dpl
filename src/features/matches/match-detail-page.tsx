import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, CalendarDays, MapPin, Trophy } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { useState } from 'react'

import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { ErrorState } from '@/components/ui/error-state'
import { Menu } from '@/components/ui/menu'
import { SegmentedTabs } from '@/components/ui/segmented-tabs'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/components/ui/toast'
import { StatusBadge } from '@/features/public/match-card'
import { TeamAvatar } from '@/features/teams/team-avatar'
import { useTimeZone } from '@/features/settings/settings-context'
import { formatMatchStart } from '@/lib/date'
import { cn } from '@/lib/utils'
import { getServices } from '@/services'
import type { MatchEventType } from '@/types/domain'

import { InningsScorecard } from './innings-scorecard'
import { MatchCharts } from './match-charts'
import { MatchFormDialog } from './match-form-dialog'
import { ScoringPanel } from './scoring-panel'

const EVENT_LABEL: Record<MatchEventType, string> = {
  'match-start': 'Match start',
  'innings-start': 'Innings',
  'innings-end': 'Innings end',
  drink: 'Drinks',
  strategy: 'Strategy',
  'rain-break': 'Rain break',
  note: 'Note',
}

export function MatchDetailPage() {
  const { matchId } = useParams<{ matchId: string }>()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const timeZone = useTimeZone()
  const {
    data: detail,
    isPending,
    error,
    refetch,
  } = useQuery({
    queryKey: ['match', matchId],
    queryFn: () => getServices().matches.get(matchId ?? ''),
    enabled: Boolean(matchId),
  })

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['match', matchId] })
    void queryClient.invalidateQueries({ queryKey: ['matches'] })
  }

  const startMutation = useMutation({
    mutationFn: () => getServices().matches.start(matchId ?? ''),
    onSuccess: () => {
      invalidate()
      toast({
        title: 'Match started',
        description: 'The match is now live.',
        variant: 'success',
      })
    },
    onError: (err) => {
      toast({
        title: 'Could not start match',
        description: err instanceof Error ? err.message : undefined,
        variant: 'danger',
      })
    },
  })

  const archiveMutation = useMutation({
    mutationFn: () => getServices().matches.archive(matchId ?? ''),
    onSuccess: () => {
      invalidate()
      toast({
        title: 'Match archived',
        description: 'The match was archived.',
        duration: 8000,
        action: {
          label: 'Undo',
          onClick: () => {
            void getServices()
              .matches.restore(matchId ?? '')
              .then(invalidate)
              .catch(() => undefined)
          },
        },
      })
    },
    onError: (err) => {
      toast({
        title: 'Could not archive match',
        description: err instanceof Error ? err.message : undefined,
        variant: 'danger',
      })
    },
  })

  const restoreMutation = useMutation({
    mutationFn: () => getServices().matches.restore(matchId ?? ''),
    onSuccess: () => {
      invalidate()
      toast({ title: 'Match restored', variant: 'success' })
    },
    onError: (err) => {
      toast({
        title: 'Could not restore match',
        description: err instanceof Error ? err.message : undefined,
        variant: 'danger',
      })
    },
  })

  const innings = detail?.innings ?? []
  const currentInnings =
    innings.find((entry) => !entry.state.isComplete) ??
    innings[innings.length - 1]
  const selectedInnings =
    innings.find((entry) => entry.innings.id === selectedId) ?? currentInnings
  const hasOverData = innings.some((entry) => entry.overSummary.length > 0)

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <Link
        to="/app/matches"
        className={cn(
          buttonVariants({ variant: 'ghost', size: 'sm' }),
          '-ml-2 self-start',
        )}
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to matches
      </Link>

      {isPending ? (
        <div
          className="flex flex-col gap-4"
          aria-busy="true"
          aria-label="Loading match"
        >
          <Skeleton className="h-28" />
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-64" />
        </div>
      ) : error ? (
        <ErrorState
          message={
            error instanceof Error ? error.message : 'Could not load match.'
          }
          onRetry={() => refetch()}
        />
      ) : detail ? (
        <>
          <Card>
            <CardContent className="flex flex-col gap-4 p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <TeamAvatar
                    shortName={detail.teamA.shortName}
                    color={detail.teamA.color}
                    className="size-10 shrink-0"
                  />
                  <h1 className="truncate text-title font-semibold text-foreground">
                    {detail.teamA.name}{' '}
                    <span className="font-normal text-muted">vs</span>{' '}
                    {detail.teamB.name}
                  </h1>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <StatusBadge status={detail.match.status} />
                  {detail.match.isArchived ? (
                    <Badge variant="outline">Archived</Badge>
                  ) : null}
                  <Menu
                    label="Match actions"
                    items={[
                      {
                        id: 'edit',
                        label: 'Edit match',
                        onSelect: () => setFormOpen(true),
                      },
                      ...(detail.match.status === 'upcoming' &&
                      !detail.match.isArchived
                        ? [
                            {
                              id: 'start',
                              label: 'Start match',
                              onSelect: () => startMutation.mutate(),
                            },
                          ]
                        : []),
                      ...(detail.match.isArchived
                        ? [
                            {
                              id: 'restore',
                              label: 'Restore',
                              onSelect: () => restoreMutation.mutate(),
                            },
                          ]
                        : [
                            {
                              id: 'archive',
                              label: 'Archive',
                              variant: 'danger' as const,
                              onSelect: () => archiveMutation.mutate(),
                            },
                          ]),
                    ]}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-muted">
                <span className="flex items-center gap-1.5">
                  <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                  {detail.match.city
                    ? `${detail.match.venue}, ${detail.match.city}`
                    : detail.match.venue}
                </span>
                <span className="flex items-center gap-1.5">
                  <CalendarDays
                    className="size-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  {formatMatchStart(detail.match.startsAt, timeZone)}
                </span>
                <span>
                  {detail.match.format}
                  {detail.match.oversLimit
                    ? ` · ${detail.match.oversLimit} overs`
                    : ''}
                </span>
                {detail.tournament ? (
                  <span className="flex items-center gap-1.5">
                    <Trophy className="size-3.5 shrink-0" aria-hidden="true" />
                    {detail.tournament.name}
                  </span>
                ) : null}
              </div>

              {detail.match.tossWinnerTeamId && detail.match.tossDecision ? (
                <p className="text-caption text-muted">
                  {
                    (detail.match.tossWinnerTeamId === detail.teamA.id
                      ? detail.teamA
                      : detail.teamB
                    ).name
                  }{' '}
                  won the toss and elected to {detail.match.tossDecision}.
                </p>
              ) : null}
            </CardContent>
          </Card>

          {innings.length > 0 ? (
            <section
              aria-labelledby="score-heading"
              className="flex flex-col gap-3"
            >
              <h2
                id="score-heading"
                className="text-section-title font-semibold text-foreground"
              >
                Score
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {innings.map((entry) => (
                  <Card key={entry.innings.id}>
                    <CardContent className="flex flex-col gap-1 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-body font-medium text-foreground">
                          {entry.team.name}
                        </span>
                        <span className="shrink-0 text-body font-semibold tabular-nums text-foreground">
                          {entry.state.runs}/{entry.state.wickets}
                          <span className="text-caption font-normal text-muted">
                            {' '}
                            ({entry.state.overs})
                          </span>
                        </span>
                      </div>
                      <span className="text-caption text-muted">
                        Run rate {entry.state.runRate.toFixed(2)}
                      </span>
                      {entry.state.target != null && !entry.state.isComplete ? (
                        <span className="text-caption text-muted">
                          Target {entry.state.target} · Need{' '}
                          {entry.state.runsRequired} off{' '}
                          {entry.state.ballsRemaining} · RRR{' '}
                          {entry.state.requiredRunRate?.toFixed(2)}
                        </span>
                      ) : null}
                    </CardContent>
                  </Card>
                ))}
              </div>
              {detail.result ? (
                <p
                  className={
                    detail.result.isTie
                      ? 'text-body font-semibold text-muted'
                      : 'text-body font-semibold text-foreground'
                  }
                >
                  {detail.result.description}
                </p>
              ) : null}
            </section>
          ) : (
            <EmptyState
              title="Match hasn't started"
              description="The scorecard and live scoring will appear here once the first innings begins."
            />
          )}

          {hasOverData ? (
            <section
              aria-labelledby="charts-heading"
              className="flex flex-col gap-3"
            >
              <h2
                id="charts-heading"
                className="text-section-title font-semibold text-foreground"
              >
                Charts
              </h2>
              <MatchCharts innings={innings} />
            </section>
          ) : null}

          {detail.match.status === 'live' && selectedInnings ? (
            <ScoringPanel
              matchId={detail.match.id}
              innings={selectedInnings}
              players={detail.players}
            />
          ) : null}

          {innings.length > 0 && selectedInnings ? (
            <section
              aria-labelledby="scorecard-heading"
              className="flex flex-col gap-4"
            >
              <div className="flex flex-col gap-3">
                <h2
                  id="scorecard-heading"
                  className="text-section-title font-semibold text-foreground"
                >
                  Scorecard
                </h2>
                {innings.length > 1 ? (
                  <SegmentedTabs
                    value={selectedInnings.innings.id}
                    onValueChange={(value) => setSelectedId(value)}
                    tabs={innings.map((entry, index) => ({
                      value: entry.innings.id,
                      label: entry.team.shortName || `Innings ${index + 1}`,
                    }))}
                    ariaLabel="Select innings"
                  />
                ) : null}
              </div>
              <InningsScorecard
                innings={selectedInnings}
                players={detail.players}
                bowlingTeam={
                  selectedInnings.team.id === detail.teamA.id
                    ? detail.teamB
                    : detail.teamA
                }
              />
            </section>
          ) : null}

          {detail.events.length > 0 ? (
            <section
              aria-labelledby="events-heading"
              className="flex flex-col gap-3"
            >
              <h2
                id="events-heading"
                className="text-section-title font-semibold text-foreground"
              >
                Match events
              </h2>
              <ul className="flex flex-col gap-2">
                {detail.events.map((event) => (
                  <li
                    key={event.id}
                    className="rounded-control border border-border bg-surface px-4 py-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-caption font-semibold text-foreground">
                        {EVENT_LABEL[event.type]}
                      </span>
                      <span className="text-caption text-muted">
                        {formatMatchStart(event.createdAt, timeZone)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-body text-muted">
                      {event.message}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      ) : null}

      {detail ? (
        <MatchFormDialog
          open={formOpen}
          onOpenChange={setFormOpen}
          match={detail.match}
          onSaved={invalidate}
        />
      ) : null}
    </div>
  )
}
