import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Printer } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'

import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { ErrorState } from '@/components/ui/error-state'
import { Menu } from '@/components/ui/menu'
import { RadioGroup } from '@/components/ui/radio-group'
import { SegmentedTabs } from '@/components/ui/segmented-tabs'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/components/ui/toast'
import { StatusBadge } from '@/features/public/match-card'
import { TeamAvatar } from '@/features/teams/team-avatar'
import { useTimeZone } from '@/features/settings/settings-context'
import { formatMatchStart } from '@/lib/date'
import { cn } from '@/lib/utils'
import {
  getServices,
  type MatchDetail,
  type SetTossInput,
  type XvInput,
} from '@/services'
import type {
  Match,
  MatchAuditKind,
  MatchEventType,
  MatchPlayer,
  Team,
} from '@/types/domain'

import { InningsScorecard } from './innings-scorecard'
import { MatchCharts } from './match-charts'
import { BallCommentary } from './match-commentary'
import { SquadPicker } from './squad-picker'
import {
  emptySquad,
  squadMapToXvs,
  type SquadMap,
  type TeamSquad,
} from './squad-utils'

const TABS = [
  { value: 'overview', label: 'Overview' },
  { value: 'scorecard', label: 'Scorecard' },
  { value: 'commentary', label: 'Commentary' },
  { value: 'squads', label: 'Squads' },
  { value: 'stats', label: 'Stats' },
  { value: 'timeline', label: 'Timeline' },
  { value: 'audit', label: 'Audit' },
  { value: 'info', label: 'Info' },
] as const

type TabValue = (typeof TABS)[number]['value']

const EVENT_LABEL: Record<MatchEventType, string> = {
  'match-start': 'Match start',
  'innings-start': 'Innings start',
  'innings-end': 'Innings end',
  toss: 'Toss',
  'swap-strike': 'Swap strike',
  retire: 'Retired hurt',
  'retire-return': 'Back at the crease',
  interruption: 'Interruption',
  review: 'Review',
  drink: 'Drinks',
  strategy: 'Strategy',
  'rain-break': 'Rain break',
  'result-published': 'Result published',
  note: 'Note',
}

const AUDIT_LABEL: Record<MatchAuditKind, string> = {
  'match-created': 'Created',
  'match-edited': 'Edited',
  'ball-recorded': 'Ball',
  'ball-voided': 'Voided',
  'ball-edited': 'Ball edited',
  'status-changed': 'Status',
  'toss-recorded': 'Toss',
  interruption: 'Interruption',
  'result-published': 'Result',
  'scorer-assigned': 'Scorers',
}

const AUDIT_VARIANT: Record<
  MatchAuditKind,
  'default' | 'neutral' | 'success' | 'warning' | 'info' | 'danger'
> = {
  'match-created': 'neutral',
  'match-edited': 'neutral',
  'ball-recorded': 'info',
  'ball-voided': 'warning',
  'ball-edited': 'warning',
  'status-changed': 'default',
  'toss-recorded': 'info',
  interruption: 'warning',
  'result-published': 'success',
  'scorer-assigned': 'neutral',
}

const yesNo = (value: boolean) => (value ? 'Yes' : 'No')

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-caption text-muted">{label}</dt>
      <dd className="truncate text-body text-foreground">{value}</dd>
    </div>
  )
}

function SquadCard({
  team,
  rows,
  playerName,
}: {
  team: Team
  rows: MatchPlayer[]
  playerName: (playerId: string) => string
}) {
  const xi = rows
    .filter((row) => row.teamId === team.id && row.role === 'xi')
    .sort((a, b) => (a.battingOrder ?? 0) - (b.battingOrder ?? 0))
  const bench = rows.filter(
    (row) => row.teamId === team.id && row.role === 'substitute',
  )
  return (
    <section
      aria-label={`${team.name} squad`}
      className="flex min-w-0 flex-col gap-3 rounded-card border border-border bg-surface p-4"
    >
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-section-title font-semibold text-foreground">
          {team.name}
        </h3>
        <p className="text-caption text-muted">
          XI {xi.length}/11 · Bench {bench.length}/4
        </p>
      </header>
      {xi.length === 0 ? (
        <p className="text-caption text-muted">No squad recorded yet.</p>
      ) : (
        <ol
          className="flex flex-col gap-1.5"
          aria-label={`${team.name} starting XI`}
        >
          {xi.map((row, index) => (
            <li
              key={row.id}
              className="flex items-center gap-2 rounded-control border border-border px-2 py-1.5"
            >
              <span className="w-6 shrink-0 text-center text-caption tabular-nums text-muted">
                {index + 1}
              </span>
              <span className="min-w-0 flex-1 truncate text-body font-medium text-foreground">
                {playerName(row.playerId)}
              </span>
              {row.isCaptain ? <Badge variant="info">C</Badge> : null}
              {row.isKeeper ? <Badge variant="info">WK</Badge> : null}
            </li>
          ))}
        </ol>
      )}
      {bench.length > 0 ? (
        <div
          className="flex flex-wrap gap-1.5"
          aria-label={`${team.name} bench`}
        >
          {bench.map((row) => (
            <span
              key={row.id}
              className="rounded-full border border-border bg-divider px-2.5 py-1 text-caption text-foreground"
            >
              {playerName(row.playerId)}
            </span>
          ))}
        </div>
      ) : null}
    </section>
  )
}

function ReasonDialog({
  title,
  description,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  title: string
  description: string
  confirmLabel: string
  onConfirm: (reason: string) => void | Promise<void>
  onClose: () => void
}) {
  const [reason, setReason] = useState('')
  const [pending, setPending] = useState(false)
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose()
      }}
    >
      <DialogContent
        role="alertdialog"
        className="max-w-md"
        onInteractOutside={(event) => {
          if (pending) event.preventDefault()
        }}
        onEscapeKeyDown={(event) => {
          if (pending) event.preventDefault()
        }}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="match-reason"
            className="text-caption font-medium text-foreground"
          >
            Reason
          </label>
          <textarea
            id="match-reason"
            rows={3}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            className="w-full rounded-control border border-input-border bg-surface px-3 py-2 text-body text-foreground transition-colors placeholder:text-muted"
            placeholder="e.g. Rain — no play possible"
          />
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={onClose}>
            Back
          </Button>
          <Button
            variant="danger"
            disabled={pending || reason.trim() === ''}
            onClick={() => {
              setPending(true)
              void Promise.resolve(onConfirm(reason.trim())).finally(() =>
                setPending(false),
              )
            }}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/**
 * Match detail with eight tabs: overview, scorecard, ball-by-ball
 * commentary, squads, stats, timeline, audit and info. Lifecycle actions
 * (start, finalize, toss, cancel, abandon, duplicate, archive) live here;
 * scoring and result publishing have their own routes.
 */
export function MatchDetailPage() {
  const { matchId } = useParams<{ matchId: string }>()
  const queryClient = useQueryClient()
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

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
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
        <MatchDetailView
          detail={detail}
          onInvalidate={() => {
            void queryClient.invalidateQueries({
              queryKey: ['match', matchId],
            })
            void queryClient.invalidateQueries({ queryKey: ['matches'] })
            void queryClient.invalidateQueries({ queryKey: ['activity'] })
          }}
        />
      ) : null}
    </div>
  )
}

function MatchDetailView({
  detail,
  onInvalidate,
}: {
  detail: MatchDetail
  onInvalidate: () => void
}) {
  const match = detail.match
  const matchId = match.id
  const navigate = useNavigate()
  const { toast } = useToast()
  const timeZone = useTimeZone()

  const [tab, setTab] = useState<TabValue>('overview')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [editSquads, setEditSquads] = useState<SquadMap>({})
  const [tossOverride, setTossOverride] = useState<{
    winner: string
    decision: 'bat' | 'bowl'
  } | null>(null)
  const [reasonMode, setReasonMode] = useState<'cancel' | 'abandon' | null>(
    null,
  )

  const { data: rosterA } = useQuery({
    queryKey: ['team-players', detail.teamA.id],
    queryFn: () => getServices().players.listByTeam(detail.teamA.id),
    enabled: editing,
  })
  const { data: rosterB } = useQuery({
    queryKey: ['team-players', detail.teamB.id],
    queryFn: () => getServices().players.listByTeam(detail.teamB.id),
    enabled: editing,
  })

  const toastError = (title: string) => (err: Error) =>
    toast({
      title,
      description: err instanceof Error ? err.message : undefined,
      variant: 'danger',
    })

  const startMutation = useMutation({
    mutationFn: () => getServices().matches.start(matchId),
    onSuccess: () => {
      onInvalidate()
      toast({
        title: 'Match started',
        description: 'The match is now live.',
        variant: 'success',
      })
    },
    onError: toastError('Could not start match'),
  })

  const finalizeMutation = useMutation({
    mutationFn: () => getServices().matches.finalize(matchId),
    onSuccess: () => {
      onInvalidate()
      toast({
        title: 'Draft finalised',
        description: 'The fixture is scheduled.',
        variant: 'success',
      })
    },
    onError: toastError('Could not finalise draft'),
  })

  const duplicateMutation = useMutation({
    mutationFn: () => getServices().matches.duplicate(matchId),
    onSuccess: (copy: Match) => {
      onInvalidate()
      toast({
        title: 'Match duplicated',
        description: 'A draft copy was created.',
        variant: 'success',
      })
      navigate(`/app/matches/${copy.id}`)
    },
    onError: toastError('Could not duplicate match'),
  })

  const setTossMutation = useMutation({
    mutationFn: (input: SetTossInput) => getServices().matches.setToss(input),
    onSuccess: () => {
      onInvalidate()
      setTossOverride(null)
      toast({ title: 'Toss recorded', variant: 'success' })
    },
    onError: toastError('Could not record toss'),
  })

  const cancelMutation = useMutation({
    mutationFn: (reason: string) =>
      getServices().matches.cancel(matchId, reason),
    onSuccess: () => {
      onInvalidate()
      setReasonMode(null)
      toast({ title: 'Match cancelled', variant: 'success' })
    },
    onError: toastError('Could not cancel match'),
  })

  const abandonMutation = useMutation({
    mutationFn: (reason: string) =>
      getServices().matches.abandon(matchId, reason),
    onSuccess: () => {
      onInvalidate()
      setReasonMode(null)
      toast({ title: 'Match abandoned', variant: 'success' })
    },
    onError: toastError('Could not abandon match'),
  })

  const archiveMutation = useMutation({
    mutationFn: () => getServices().matches.archive(matchId),
    onSuccess: () => {
      onInvalidate()
      toast({
        title: 'Match archived',
        description: 'The match was archived.',
        duration: 8000,
        action: {
          label: 'Undo',
          onClick: () => {
            void getServices()
              .matches.restore(matchId)
              .then(onInvalidate)
              .catch(() => undefined)
          },
        },
      })
    },
    onError: toastError('Could not archive match'),
  })

  const restoreMutation = useMutation({
    mutationFn: () => getServices().matches.restore(matchId),
    onSuccess: () => {
      onInvalidate()
      toast({ title: 'Match restored', variant: 'success' })
    },
    onError: toastError('Could not restore match'),
  })

  const saveSquadsMutation = useMutation({
    mutationFn: (xis: XvInput[]) =>
      getServices().matches.saveSquads(matchId, xis),
    onSuccess: () => {
      onInvalidate()
      setEditing(false)
      toast({ title: 'Squads saved', variant: 'success' })
    },
    onError: toastError('Could not save squads'),
  })

  const innings = detail.innings
  const currentInnings =
    innings.find((entry) => !entry.state.isComplete) ??
    innings[innings.length - 1]
  const selectedInnings =
    innings.find((entry) => entry.innings.id === selectedId) ?? currentInnings
  const hasOverData = innings.some((entry) => entry.overSummary.length > 0)

  const canStart =
    !match.isDraft &&
    !match.isArchived &&
    (match.status === 'scheduled' || match.status === 'toss-done')
  const canCancel = canStart
  const canAbandon =
    !match.isArchived &&
    (match.status === 'live' || match.status === 'innings-break')
  const isScorable = canAbandon
  const canEditSquads =
    !match.isArchived &&
    (match.isDraft ||
      match.status === 'scheduled' ||
      match.status === 'toss-done')

  const tossWinner = tossOverride?.winner ?? match.tossWinnerTeamId ?? ''
  const tossDecision = tossOverride?.decision ?? match.tossDecision ?? 'bat'

  const playerName = (playerId: string) =>
    detail.players.find((player) => player.id === playerId)?.name ?? playerId
  const userName = (userId?: string) =>
    userId
      ? (detail.officials.find((user) => user.id === userId)?.name ?? userId)
      : '—'

  const startEditSquads = () => {
    const next: SquadMap = {}
    for (const team of [detail.teamA, detail.teamB]) {
      const rows = detail.squad.filter((row) => row.teamId === team.id)
      const xi = rows
        .filter((row) => row.role === 'xi')
        .sort((a, b) => (a.battingOrder ?? 0) - (b.battingOrder ?? 0))
      const squad: TeamSquad = {
        xi: xi.map((row) => row.playerId),
        bench: rows
          .filter((row) => row.role === 'substitute')
          .map((row) => row.playerId),
        captainId: xi.find((row) => row.isCaptain)?.playerId ?? '',
        keeperId: xi.find((row) => row.isKeeper)?.playerId ?? '',
      }
      next[team.id] = squad
    }
    setEditSquads(next)
    setEditing(true)
  }

  const togglePlayer = (teamId: string, playerId: string) => {
    setEditSquads((prev) => {
      const squad = prev[teamId] ?? emptySquad()
      const next: TeamSquad = {
        ...squad,
        xi: [...squad.xi],
        bench: [...squad.bench],
      }
      if (next.xi.includes(playerId)) {
        next.xi = next.xi.filter((id) => id !== playerId)
        if (next.captainId === playerId) next.captainId = ''
        if (next.keeperId === playerId) next.keeperId = ''
      } else if (next.bench.includes(playerId)) {
        next.bench = next.bench.filter((id) => id !== playerId)
      } else if (next.xi.length < 11) {
        next.xi.push(playerId)
      } else if (next.bench.length < 4) {
        next.bench.push(playerId)
      } else {
        return prev
      }
      return { ...prev, [teamId]: next }
    })
  }

  const toggleCaptain = (teamId: string, playerId: string) => {
    setEditSquads((prev) => {
      const squad = prev[teamId] ?? emptySquad()
      return {
        ...prev,
        [teamId]: {
          ...squad,
          captainId: squad.captainId === playerId ? '' : playerId,
        },
      }
    })
  }

  const toggleKeeper = (teamId: string, playerId: string) => {
    setEditSquads((prev) => {
      const squad = prev[teamId] ?? emptySquad()
      return {
        ...prev,
        [teamId]: {
          ...squad,
          keeperId: squad.keeperId === playerId ? '' : playerId,
        },
      }
    })
  }

  return (
    <>
      <Card>
        <CardContent className="flex flex-col gap-4 p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <TeamAvatar
                shortName={detail.teamA.shortName}
                color={detail.teamA.color}
                photoUrl={detail.teamA.photoUrl}
                className="size-10 shrink-0"
              />
              <h1 className="truncate text-title font-semibold text-foreground">
                {detail.teamA.name}{' '}
                <span className="font-normal text-muted">vs</span>{' '}
                {detail.teamB.name}
              </h1>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <StatusBadge status={match.status} />
              {match.isDraft ? <Badge variant="outline">Draft</Badge> : null}
              {match.isArchived ? (
                <Badge variant="outline">Archived</Badge>
              ) : null}
              <Menu
                label="Match actions"
                items={[
                  {
                    id: 'duplicate',
                    label: 'Duplicate as draft',
                    onSelect: () => duplicateMutation.mutate(),
                  },
                  ...(canCancel
                    ? [
                        {
                          id: 'cancel',
                          label: 'Cancel match',
                          variant: 'danger' as const,
                          onSelect: () => setReasonMode('cancel'),
                        },
                      ]
                    : []),
                  ...(canAbandon
                    ? [
                        {
                          id: 'abandon',
                          label: 'Abandon match',
                          variant: 'danger' as const,
                          onSelect: () => setReasonMode('abandon'),
                        },
                      ]
                    : []),
                  ...(match.isArchived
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
            <span>
              {detail.venue
                ? detail.venue.city
                  ? `${detail.venue.name}, ${detail.venue.city}`
                  : detail.venue.name
                : 'Venue TBD'}
            </span>
            <span>{formatMatchStart(match.startsAt, timeZone)}</span>
            <span>
              {match.format}
              {match.oversPerInnings
                ? ` · ${match.oversPerInnings} overs`
                : ' · unlimited overs'}
            </span>
            {detail.tournament ? (
              <span>
                {detail.tournament.name}
                {match.stage ? ` · ${match.stage}` : ''}
              </span>
            ) : null}
            {match.matchNumber ? <span>Match #{match.matchNumber}</span> : null}
          </div>

          {match.tossWinnerTeamId && match.tossDecision ? (
            <p className="text-caption text-muted">
              {
                (match.tossWinnerTeamId === detail.teamA.id
                  ? detail.teamA
                  : detail.teamB
                ).name
              }{' '}
              won the toss and elected to {match.tossDecision}.
            </p>
          ) : null}

          {match.abandonReason ? (
            <p className="text-body font-medium text-danger">
              {match.status === 'cancelled' ? 'Cancelled' : 'Abandoned'} —{' '}
              {match.abandonReason}
            </p>
          ) : null}
        </CardContent>
      </Card>

      <SegmentedTabs
        className="w-full overflow-x-auto"
        value={tab}
        onValueChange={(value) => setTab(value as TabValue)}
        tabs={[...TABS]}
        ariaLabel="Match sections"
      />

      {tab === 'overview' ? (
        <div className="flex flex-col gap-4">
          {innings.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {innings.map((entry) => (
                <Card key={entry.innings.id}>
                  <CardContent className="flex flex-col gap-1 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-body font-medium text-foreground">
                        {entry.team.name}
                        {entry.innings.kind === 'super-over'
                          ? ' (super over)'
                          : ''}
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
          ) : (
            <EmptyState
              title="Match hasn't started"
              description="The scorecard will appear here once the first innings begins."
            />
          )}

          {detail.result ? (
            <div className="flex flex-wrap items-center gap-2">
              <p
                className={
                  detail.result.isTie
                    ? 'text-body font-semibold text-muted'
                    : 'text-body font-semibold text-foreground'
                }
              >
                {detail.result.description}
              </p>
              {match.resultPublishedAt ? (
                <Badge variant="success">Result published</Badge>
              ) : (
                <Badge variant="warning">Not published</Badge>
              )}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            {match.isDraft ? (
              <Button
                onClick={() => finalizeMutation.mutate()}
                disabled={finalizeMutation.isPending}
              >
                Finalize draft
              </Button>
            ) : null}
            {canStart ? (
              <Button
                onClick={() => startMutation.mutate()}
                disabled={startMutation.isPending}
              >
                Start match
              </Button>
            ) : null}
            {isScorable ? (
              <Link
                to={`/app/matches/${matchId}/score`}
                className={buttonVariants({ variant: 'primary' })}
              >
                Open scoring console
              </Link>
            ) : null}
            {match.status === 'completed' ? (
              <Link
                to={`/app/matches/${matchId}/result`}
                className={buttonVariants({ variant: 'outline' })}
              >
                {match.resultPublishedAt ? 'View result' : 'Publish result'}
              </Link>
            ) : null}
            {match.isDraft ? (
              <span className="text-caption text-muted">
                Drafts are visible only in the Drafts tab and must be finalised
                before play.
              </span>
            ) : null}
          </div>

          {canStart ? (
            <Card>
              <CardContent className="flex flex-col gap-3 p-4">
                <h2 className="text-section-title font-semibold text-foreground">
                  {match.tossWinnerTeamId ? 'Update toss' : 'Toss'}
                </h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  <RadioGroup
                    label="Toss winner"
                    value={tossWinner}
                    onValueChange={(value) =>
                      setTossOverride({ winner: value, decision: tossDecision })
                    }
                    options={[
                      { value: detail.teamA.id, label: detail.teamA.name },
                      { value: detail.teamB.id, label: detail.teamB.name },
                    ]}
                  />
                  <RadioGroup
                    label="Elected to"
                    value={tossDecision}
                    onValueChange={(value) =>
                      setTossOverride({
                        winner: tossWinner || detail.teamA.id,
                        decision: value === 'bowl' ? 'bowl' : 'bat',
                      })
                    }
                    options={[
                      { value: 'bat', label: 'Bat' },
                      { value: 'bowl', label: 'Bowl' },
                    ]}
                  />
                </div>
                <div>
                  <Button
                    size="sm"
                    disabled={!tossWinner || setTossMutation.isPending}
                    onClick={() =>
                      setTossMutation.mutate({
                        matchId,
                        winnerTeamId: tossWinner,
                        decision: tossDecision,
                      })
                    }
                  >
                    {match.tossWinnerTeamId ? 'Update toss' : 'Record toss'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : null}
        </div>
      ) : null}

      {tab === 'squads' ? (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-caption text-muted">
              Squads can be changed up to the first ball.
            </p>
            {canEditSquads && !editing ? (
              <Button variant="outline" size="sm" onClick={startEditSquads}>
                Edit squads
              </Button>
            ) : null}
          </div>

          {editing ? (
            <>
              <div className="grid gap-4 lg:grid-cols-2">
                <SquadPicker
                  teamId={detail.teamA.id}
                  teamName={detail.teamA.name}
                  roster={rosterA}
                  squad={editSquads[detail.teamA.id] ?? emptySquad()}
                  onToggle={togglePlayer}
                  onCaptain={toggleCaptain}
                  onKeeper={toggleKeeper}
                />
                <SquadPicker
                  teamId={detail.teamB.id}
                  teamName={detail.teamB.name}
                  roster={rosterB}
                  squad={editSquads[detail.teamB.id] ?? emptySquad()}
                  onToggle={togglePlayer}
                  onCaptain={toggleCaptain}
                  onKeeper={toggleKeeper}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  onClick={() =>
                    saveSquadsMutation.mutate(squadMapToXvs(editSquads))
                  }
                  disabled={saveSquadsMutation.isPending}
                >
                  Save squads
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => setEditing(false)}
                  disabled={saveSquadsMutation.isPending}
                >
                  Cancel
                </Button>
              </div>
            </>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              <SquadCard
                team={detail.teamA}
                rows={detail.squad}
                playerName={playerName}
              />
              <SquadCard
                team={detail.teamB}
                rows={detail.squad}
                playerName={playerName}
              />
            </div>
          )}
        </div>
      ) : null}

      {tab === 'scorecard' ? (
        innings.length > 0 && selectedInnings ? (
          <div className="flex flex-col gap-4">
            {innings.length > 1 ? (
              <SegmentedTabs
                value={selectedInnings.innings.id}
                onValueChange={(value) => setSelectedId(value)}
                tabs={innings.map((entry, index) => ({
                  value: entry.innings.id,
                  label:
                    entry.innings.kind === 'super-over'
                      ? `SO ${entry.team.shortName}`
                      : entry.team.shortName || `Innings ${index + 1}`,
                }))}
                ariaLabel="Select innings"
              />
            ) : null}
            <div className="flex justify-end" data-no-print>
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.print()}
              >
                <Printer className="size-4" aria-hidden="true" />
                Print scorecard
              </Button>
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
          </div>
        ) : (
          <EmptyState
            title="No scorecard yet"
            description="The scorecard appears once the first innings begins."
          />
        )
      ) : null}

      {tab === 'stats' ? (
        hasOverData ? (
          <MatchCharts
            innings={innings}
            players={detail.players}
            powerplayOvers={match.powerplayOvers ?? undefined}
          />
        ) : (
          <EmptyState
            title="No stats yet"
            description="Stats appear once overs have been bowled."
          />
        )
      ) : null}

      {tab === 'commentary' ? (
        <BallCommentary
          ballEvents={detail.ballEvents}
          innings={innings}
          players={detail.players}
        />
      ) : null}

      {tab === 'timeline' ? (
        detail.events.length > 0 ? (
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
                <p className="mt-0.5 text-body text-muted">{event.message}</p>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            title="No timeline yet"
            description="Toss, interruptions, innings changes and reviews appear here as the match unfolds."
          />
        )
      ) : null}

      {tab === 'audit' ? (
        detail.audit.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {[...detail.audit]
              .sort((a, b) => b.at.localeCompare(a.at))
              .map((entry) => (
                <li
                  key={entry.id}
                  className="rounded-control border border-border bg-surface px-4 py-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant={AUDIT_VARIANT[entry.kind]}>
                      {AUDIT_LABEL[entry.kind]}
                    </Badge>
                    <span className="text-caption text-muted">
                      {formatMatchStart(entry.at, timeZone)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-body font-medium text-foreground">
                    {entry.summary}
                  </p>
                  {entry.detail ? (
                    <p className="mt-0.5 text-caption text-muted">
                      {entry.detail}
                    </p>
                  ) : null}
                  <p className="mt-0.5 text-caption text-muted">
                    {entry.byUserId ? userName(entry.byUserId) : 'System'}
                  </p>
                </li>
              ))}
          </ul>
        ) : (
          <EmptyState
            title="No audit entries"
            description="Actions on this match will be recorded here."
          />
        )
      ) : null}

      {tab === 'info' ? (
        <Card>
          <CardContent className="flex flex-col gap-5 p-5">
            <section className="flex flex-col gap-2.5">
              <h2 className="text-section-title font-semibold text-foreground">
                Fixture
              </h2>
              <dl className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
                <InfoRow label="Stage" value={match.stage ?? '—'} />
                <InfoRow label="Round" value={match.round ?? '—'} />
                <InfoRow
                  label="Match number"
                  value={match.matchNumber ? `#${match.matchNumber}` : '—'}
                />
                <InfoRow
                  label="Tournament"
                  value={detail.tournament?.name ?? '—'}
                />
              </dl>
            </section>

            <section className="flex flex-col gap-2.5">
              <h2 className="text-section-title font-semibold text-foreground">
                Schedule & venue
              </h2>
              <dl className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
                <InfoRow
                  label="Start"
                  value={formatMatchStart(match.startsAt, timeZone)}
                />
                <InfoRow label="Timezone" value={match.timezone} />
                <InfoRow
                  label="Venue"
                  value={
                    detail.venue
                      ? detail.venue.city
                        ? `${detail.venue.name}, ${detail.venue.city}`
                        : detail.venue.name
                      : '—'
                  }
                />
                <InfoRow label="Pitch notes" value={match.pitchNotes ?? '—'} />
              </dl>
            </section>

            <section className="flex flex-col gap-2.5">
              <h2 className="text-section-title font-semibold text-foreground">
                Format & rules
              </h2>
              <dl className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
                <InfoRow label="Format" value={match.format} />
                <InfoRow
                  label="Overs per innings"
                  value={
                    match.oversPerInnings == null
                      ? 'Unlimited'
                      : String(match.oversPerInnings)
                  }
                />
                <InfoRow
                  label="Balls per over"
                  value={String(match.ballsPerOver)}
                />
                <InfoRow
                  label="Max overs per bowler"
                  value={
                    match.maxOversPerBowler == null
                      ? 'Default (one fifth)'
                      : String(match.maxOversPerBowler)
                  }
                />
                <InfoRow
                  label="Powerplay"
                  value={
                    match.powerplayOvers == null
                      ? 'None'
                      : `${match.powerplayOvers} overs`
                  }
                />
                <InfoRow
                  label="Innings per side"
                  value={
                    match.inningsPerSide === 2
                      ? 'Two innings (chase)'
                      : 'One innings'
                  }
                />
                <InfoRow
                  label="Rules"
                  value={
                    [
                      match.dlsEnabled ? 'DLS' : null,
                      match.superOverEnabled ? 'Super over' : null,
                      match.freeHitOnNoBall ? 'Free hit' : null,
                      match.wideBallReBowl ? 'Wide re-bowl' : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'None'
                  }
                />
              </dl>
            </section>

            <section className="flex flex-col gap-2.5">
              <h2 className="text-section-title font-semibold text-foreground">
                People
              </h2>
              <dl className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
                <InfoRow label="Umpire 1" value={userName(match.umpire1Id)} />
                <InfoRow label="Umpire 2" value={userName(match.umpire2Id)} />
                <InfoRow
                  label="Third umpire"
                  value={userName(match.thirdUmpireId)}
                />
                <InfoRow
                  label="Match referee"
                  value={userName(match.matchRefereeId)}
                />
                <InfoRow
                  label="Scorers"
                  value={
                    match.scorerUserIds.length > 0
                      ? match.scorerUserIds.map((id) => userName(id)).join(', ')
                      : '—'
                  }
                />
              </dl>
            </section>

            <section className="flex flex-col gap-2.5">
              <h2 className="text-section-title font-semibold text-foreground">
                Administration
              </h2>
              <dl className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
                <InfoRow
                  label="Visibility"
                  value={match.visibility === 'public' ? 'Public' : 'Private'}
                />
                <InfoRow label="Public slug" value={match.publicSlug} />
                <InfoRow
                  label="Notify followers"
                  value={yesNo(match.notifyFollowers)}
                />
                <InfoRow
                  label="Created"
                  value={`${formatMatchStart(match.createdAt, timeZone)} · ${userName(match.createdBy)}`}
                />
                <div className="flex min-w-0 flex-col sm:col-span-2">
                  <dt className="text-caption text-muted">Notes</dt>
                  <dd className="text-body text-foreground">
                    {match.notes ?? '—'}
                  </dd>
                </div>
              </dl>
            </section>
          </CardContent>
        </Card>
      ) : null}

      {reasonMode ? (
        <ReasonDialog
          key={reasonMode}
          title={reasonMode === 'cancel' ? 'Cancel match' : 'Abandon match'}
          description={
            reasonMode === 'cancel'
              ? 'The match will be marked cancelled. This cannot be undone.'
              : 'The match will end immediately as abandoned (no result). This cannot be undone.'
          }
          confirmLabel={reasonMode === 'cancel' ? 'Cancel match' : 'Abandon'}
          onConfirm={async (reason) => {
            try {
              if (reasonMode === 'cancel') {
                await cancelMutation.mutateAsync(reason)
              } else {
                await abandonMutation.mutateAsync(reason)
              }
            } catch {
              // The mutation's onError already toasted the failure.
            }
          }}
          onClose={() => setReasonMode(null)}
        />
      ) : null}
    </>
  )
}
