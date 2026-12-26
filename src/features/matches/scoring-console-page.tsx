import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'

import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ErrorState } from '@/components/ui/error-state'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/components/ui/toast'
import { useAuth } from '@/features/auth/auth-context'
import { StatusBadge } from '@/features/public/match-card'
import { cn } from '@/lib/utils'
import { getServices, type ScoringContext, type ScoringState } from '@/services'
import type { ExtraType, WicketKind } from '@/types/domain'

const RUN_OPTIONS = [0, 1, 2, 3, 4, 5, 6]

const EXTRA_OPTIONS: { value: ExtraType; label: string }[] = [
  { value: 'wide', label: 'Wide' },
  { value: 'no-ball', label: 'No ball' },
  { value: 'bye', label: 'Bye' },
  { value: 'leg-bye', label: 'Leg bye' },
  { value: 'penalty', label: 'Penalty' },
]

const RUNNING_EXTRAS = new Set<ExtraType>(['bye', 'leg-bye', 'penalty'])

const WICKET_OPTIONS: { value: WicketKind; label: string }[] = [
  { value: 'bowled', label: 'Bowled' },
  { value: 'caught', label: 'Caught' },
  { value: 'caught-behind', label: 'Caught behind' },
  { value: 'run-out', label: 'Run out' },
  { value: 'lbw', label: 'LBW' },
  { value: 'stumped', label: 'Stumped' },
  { value: 'hit-wicket', label: 'Hit wicket' },
]

const FIELDER_KINDS = new Set<WicketKind>([
  'caught',
  'caught-behind',
  'run-out',
  'stumped',
])

interface BallRow {
  ballId: string
  label: string
  token: string
}

/**
 * Live scoring console for one match. Records deliveries against the active
 * innings, offers undo plus in-place corrections (void/edit), and the
 * between-balls actions the engine supports (swap, retire, interruption with
 * a DLS-style revised target).
 */
export function ScoringConsolePage() {
  const { matchId } = useParams<{ matchId: string }>()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const { session } = useAuth()

  const [runs, setRuns] = useState(0)
  const [extraType, setExtraType] = useState<ExtraType | null>(null)
  const [extraRuns, setExtraRuns] = useState(1)
  const [isWicket, setIsWicket] = useState(false)
  const [wicketKind, setWicketKind] = useState<WicketKind>('bowled')
  const [dismissedId, setDismissedId] = useState('')
  const [fielderId, setFielderId] = useState('')
  const [commentary, setCommentary] = useState('')
  const [bowlerOverride, setBowlerOverride] = useState<string | null>(null)
  const [nextBatterId, setNextBatterId] = useState('')
  const [overEnd, setOverEnd] = useState<{
    over: number
    runs: number
    wickets: number
  } | null>(null)
  const [overBowlerId, setOverBowlerId] = useState('')

  const [voidTarget, setVoidTarget] = useState<BallRow | null>(null)
  const [voidReason, setVoidReason] = useState('')
  const [editTarget, setEditTarget] = useState<BallRow | null>(null)
  const [editRuns, setEditRuns] = useState('0')
  const [editNote, setEditNote] = useState('')

  const [retirePlayerId, setRetirePlayerId] = useState('')
  const [retireReturns, setRetireReturns] = useState(true)
  const [retireReason, setRetireReason] = useState('')
  const [interruptReason, setInterruptReason] = useState('')
  const [interruptTarget, setInterruptTarget] = useState('')

  const {
    data: ctx,
    isPending,
    error,
    refetch,
  } = useQuery({
    queryKey: ['scoring-context', matchId],
    queryFn: () => getServices().scoring.getContext(matchId ?? ''),
    enabled: Boolean(matchId),
  })
  const { data: detail } = useQuery({
    queryKey: ['match', matchId],
    queryFn: () => getServices().matches.get(matchId ?? ''),
    enabled: Boolean(matchId),
  })

  const applyContext = (next: ScoringContext) => {
    queryClient.setQueryData(['scoring-context', matchId], next)
    void queryClient.invalidateQueries({ queryKey: ['match', matchId] })
    void queryClient.invalidateQueries({ queryKey: ['matches'] })
  }

  const toastError = (title: string) => (err: Error) =>
    toast({
      title,
      description: err instanceof Error ? err.message : undefined,
      variant: 'danger',
    })

  const playerName = (playerId?: string | null) =>
    playerId
      ? (detail?.players.find((player) => player.id === playerId)?.name ??
        'Unknown player')
      : '—'

  const recentBalls = useMemo<BallRow[]>(() => {
    if (!ctx) return []
    const rows: BallRow[] = []
    for (const over of ctx.overs.slice(-2)) {
      over.tokens.forEach((token, index) => {
        const ballId = over.ballIds[index]
        if (ballId) {
          rows.push({ ballId, label: `${over.over}.${index + 1}`, token })
        }
      })
    }
    return rows.slice(-8).reverse()
  }, [ctx])

  const state = ctx?.state
  const match = ctx?.match
  const nextBall = ctx?.nextBall ?? null
  const creaseStrikerId = nextBall?.strikerId ?? state?.strikerId ?? undefined
  const creaseNonStrikerId =
    nextBall?.nonStrikerId ?? state?.nonStrikerId ?? undefined
  const effectiveBowlerId =
    (bowlerOverride &&
      ctx?.bowlerOptions.find(
        (option) => option.playerId === bowlerOverride && option.eligible,
      )?.playerId) ||
    nextBall?.bowlerId ||
    ''
  const inningsComplete = state?.isComplete ?? false
  const scoringState: ScoringState =
    match?.status !== 'live'
      ? 'locked'
      : (match?.scorerUserIds.length ?? 0) === 0
        ? 'no-scorer'
        : (ctx?.unsyncedBalls ?? 0) > 0
          ? 'offline'
          : 'scoring'
  const battingTeam = detail?.innings.find(
    (entry) => entry.innings.id === ctx?.inningsId,
  )?.team
  const retiredBatters = (state?.batting ?? []).filter(
    (batter) => batter.retiredHurt && !batter.out,
  )
  const bowlerState = state?.bowling.find(
    (entry) => entry.playerId === effectiveBowlerId,
  )

  const resetBallForm = () => {
    setRuns(0)
    setExtraType(null)
    setExtraRuns(1)
    setIsWicket(false)
    setWicketKind('bowled')
    setDismissedId('')
    setFielderId('')
    setNextBatterId('')
    setCommentary('')
    setBowlerOverride(null)
  }

  const recordBallMutation = useMutation({
    mutationFn: () =>
      getServices().scoring.recordBall({
        matchId: matchId ?? '',
        bowlerId: effectiveBowlerId ?? '',
        runsOffBat: runs,
        extraType: extraType ?? undefined,
        extraRuns:
          extraType && RUNNING_EXTRAS.has(extraType) ? extraRuns : undefined,
        isWicket,
        wicketKind: isWicket ? wicketKind : undefined,
        dismissedPlayerId: isWicket
          ? dismissedId || creaseStrikerId || undefined
          : undefined,
        fielderId:
          isWicket && FIELDER_KINDS.has(wicketKind)
            ? fielderId || undefined
            : undefined,
        nextBatterId: isWicket && nextBatterId ? nextBatterId : undefined,
        commentary: commentary.trim() || undefined,
        recordedByUserId: session?.user.id,
      }),
    onSuccess: (next) => {
      const previousOver = ctx?.nextBall?.over ?? 0
      applyContext(next)
      resetBallForm()
      toast({ title: 'Ball recorded', variant: 'success' })
      const finishedOver = next.overs.find(
        (entry) => entry.over === previousOver,
      )
      if (
        !next.state.isComplete &&
        next.nextBall &&
        next.nextBall.over > previousOver &&
        finishedOver
      ) {
        setOverBowlerId(next.nextBall.bowlerId)
        setOverEnd({
          over: previousOver,
          runs: finishedOver.runs,
          wickets: finishedOver.wickets,
        })
      }
    },
    onError: toastError('Could not record ball'),
  })

  const undoMutation = useMutation({
    mutationFn: () => getServices().scoring.undoLastBall(matchId ?? ''),
    onSuccess: (next) => {
      applyContext(next)
      toast({ title: 'Last ball undone' })
    },
    onError: toastError('Could not undo'),
  })

  const voidBallMutation = useMutation({
    mutationFn: () =>
      getServices().scoring.voidBall({
        matchId: matchId ?? '',
        ballId: voidTarget?.ballId ?? '',
        reason: voidReason.trim(),
        byUserId: session?.user.id,
      }),
    onSuccess: (next) => {
      applyContext(next)
      setVoidTarget(null)
      setVoidReason('')
      toast({ title: 'Delivery voided', variant: 'success' })
    },
    onError: toastError('Could not void delivery'),
  })

  const editBallMutation = useMutation({
    mutationFn: () =>
      getServices().scoring.editBall({
        matchId: matchId ?? '',
        ballId: editTarget?.ballId ?? '',
        patch: { runsOffBat: Number(editRuns) },
        note: editNote.trim(),
        byUserId: session?.user.id,
      }),
    onSuccess: (next) => {
      applyContext(next)
      setEditTarget(null)
      setEditRuns('0')
      setEditNote('')
      toast({ title: 'Delivery corrected', variant: 'success' })
    },
    onError: toastError('Could not correct delivery'),
  })

  const swapMutation = useMutation({
    mutationFn: () =>
      getServices().scoring.swapStrike(matchId ?? '', session?.user.id),
    onSuccess: (next) => {
      applyContext(next)
      toast({ title: 'Strike swapped' })
    },
    onError: toastError('Could not swap strike'),
  })

  const retireMutation = useMutation({
    mutationFn: () =>
      getServices().scoring.retireBatter({
        matchId: matchId ?? '',
        playerId: retirePlayerId,
        returns: retireReturns,
        reason: retireReason.trim() || undefined,
        byUserId: session?.user.id,
      }),
    onSuccess: (next) => {
      applyContext(next)
      setRetirePlayerId('')
      setRetireReason('')
      toast({ title: 'Batter retired', variant: 'success' })
    },
    onError: toastError('Could not retire batter'),
  })

  const returnMutation = useMutation({
    mutationFn: (playerId: string) =>
      getServices().scoring.retireReturn({
        matchId: matchId ?? '',
        playerId,
        byUserId: session?.user.id,
      }),
    onSuccess: (next) => {
      applyContext(next)
      toast({ title: 'Batter back at the crease', variant: 'success' })
    },
    onError: toastError('Could not return batter'),
  })

  const interruptionMutation = useMutation({
    mutationFn: () =>
      getServices().scoring.recordInterruption({
        matchId: matchId ?? '',
        reason: interruptReason.trim(),
        revisedTargetRuns:
          interruptTarget.trim() === '' ? undefined : Number(interruptTarget),
        byUserId: session?.user.id,
      }),
    onSuccess: (next) => {
      applyContext(next)
      setInterruptReason('')
      setInterruptTarget('')
      toast({ title: 'Interruption recorded', variant: 'success' })
    },
    onError: toastError('Could not record interruption'),
  })

  const syncMutation = useMutation({
    mutationFn: () => getServices().scoring.syncOfflineBalls(matchId ?? ''),
    onSuccess: (next) => {
      applyContext(next)
      toast({ title: 'Deliveries synced', variant: 'success' })
    },
    onError: toastError('Could not sync deliveries'),
  })

  const superOverMutation = useMutation({
    mutationFn: () => getServices().matches.startSuperOver(matchId ?? ''),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['scoring-context', matchId],
      })
      void queryClient.invalidateQueries({ queryKey: ['match', matchId] })
      void queryClient.invalidateQueries({ queryKey: ['matches'] })
      toast({ title: 'Super over started', variant: 'success' })
    },
    onError: toastError('Could not start the super over'),
  })

  const busy =
    recordBallMutation.isPending ||
    undoMutation.isPending ||
    voidBallMutation.isPending ||
    editBallMutation.isPending ||
    swapMutation.isPending ||
    retireMutation.isPending ||
    returnMutation.isPending ||
    interruptionMutation.isPending ||
    syncMutation.isPending ||
    superOverMutation.isPending

  // Destructured so the keyboard effect can depend on stable references.
  const undoLastBall = undoMutation.mutate
  const swapStrike = swapMutation.mutate

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }
      if (document.querySelector('[role="dialog"]')) return
      if (event.key >= '0' && event.key <= '6') {
        if (!extraType && !busy) setRuns(Number(event.key))
        return
      }
      if (busy) return
      const key = event.key.toLowerCase()
      if (key === 'u') {
        const nothingToUndo =
          !state || (state.balls === 0 && state.currentOver.length === 0)
        if (!nothingToUndo) undoLastBall()
      } else if (key === 's') {
        if (!inningsComplete && nextBall) swapStrike()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    busy,
    extraType,
    inningsComplete,
    nextBall,
    state,
    undoLastBall,
    swapStrike,
  ])

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <Link
        to={`/app/matches/${matchId ?? ''}`}
        className={cn(
          buttonVariants({ variant: 'ghost', size: 'sm' }),
          '-ml-2 self-start',
        )}
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to match
      </Link>

      {isPending ? (
        <div
          className="flex flex-col gap-4"
          aria-busy="true"
          aria-label="Loading scoring context"
        >
          <Skeleton className="h-28" />
          <Skeleton className="h-64" />
        </div>
      ) : error || !ctx || !state || !match ? (
        <ErrorState
          message={
            error instanceof Error
              ? error.message
              : 'Could not load the scoring context.'
          }
          onRetry={() => refetch()}
        />
      ) : (
        <>
          <Card>
            <CardContent className="flex flex-col gap-3 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h1 className="truncate text-title font-semibold text-foreground">
                    Scoring console
                  </h1>
                  <p className="mt-0.5 text-caption text-muted">
                    {battingTeam ? `${battingTeam.name} batting` : ''}
                    {ctx.inningsKind === 'super-over' ? ' · Super over' : ''}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <StatusBadge status={match.status} />
                  {nextBall?.isFreeHit ? (
                    <Badge variant="warning">Free hit</Badge>
                  ) : null}
                </div>
              </div>

              <p
                aria-live="polite"
                className="text-4xl font-semibold tabular-nums text-foreground"
              >
                {state.runs}/{state.wickets}{' '}
                <span className="text-xl font-normal text-muted">
                  ({state.overs})
                </span>
              </p>

              {ctx.target && !inningsComplete ? (
                <p className="text-body text-muted">
                  Target {ctx.target.runs} · Need {state.runsRequired} off{' '}
                  {state.ballsRemaining} · RRR{' '}
                  {state.requiredRunRate?.toFixed(2)}
                </p>
              ) : null}

              {ctx.unsyncedBalls > 0 ? (
                <div className="flex flex-wrap items-center gap-2 rounded-control border border-warning/40 bg-warning/10 px-3 py-2">
                  <p className="text-caption font-medium text-foreground">
                    {ctx.unsyncedBalls}{' '}
                    {ctx.unsyncedBalls === 1 ? 'delivery' : 'deliveries'}{' '}
                    pending sync.
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => syncMutation.mutate()}
                  >
                    Sync now
                  </Button>
                </div>
              ) : null}

              {scoringState === 'locked' ? (
                <div className="rounded-control border border-border bg-divider px-3 py-2">
                  <p className="text-caption font-medium text-foreground">
                    {match.status === 'completed'
                      ? 'Locked — scoring is closed for this completed match. Ball corrections remain available.'
                      : 'Locked — an innings break is in progress. Scoring resumes with the next innings.'}
                  </p>
                </div>
              ) : null}

              {scoringState === 'no-scorer' ? (
                <div className="flex flex-wrap items-center gap-2 rounded-control border border-warning/40 bg-warning/10 px-3 py-2">
                  <p className="text-caption font-medium text-foreground">
                    Needs review — no scorer is assigned to this match.
                  </p>
                  <Link
                    to="/app/matches"
                    className={buttonVariants({
                      variant: 'outline',
                      size: 'sm',
                    })}
                  >
                    Assign scorers
                  </Link>
                </div>
              ) : null}

              {inningsComplete ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="success">Innings complete</Badge>
                  {match.status === 'completed' ? (
                    <Link
                      to={`/app/matches/${match.id}/result`}
                      className={buttonVariants({
                        variant: 'outline',
                        size: 'sm',
                      })}
                    >
                      Open result flow
                    </Link>
                  ) : null}
                  {match.status === 'live' &&
                  match.superOverEnabled &&
                  ctx.inningsKind === 'innings' ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => superOverMutation.mutate()}
                    >
                      Start super over
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardContent className="flex flex-col gap-2 p-4">
                <h2 className="text-section-title font-semibold text-foreground">
                  At the crease
                </h2>
                {[creaseStrikerId, creaseNonStrikerId].map((playerId) => {
                  const batter = state.batting.find(
                    (entry) => entry.playerId === playerId,
                  )
                  return (
                    <div
                      key={playerId ?? 'none'}
                      className="flex items-center justify-between gap-2 rounded-control border border-border px-3 py-2"
                    >
                      <span className="min-w-0 truncate text-body font-medium text-foreground">
                        {playerName(playerId)}
                        {playerId === creaseStrikerId ? (
                          <span className="ml-1.5 text-caption text-muted">
                            (striker)
                          </span>
                        ) : null}
                      </span>
                      <span className="shrink-0 text-caption tabular-nums text-muted">
                        {batter
                          ? `${batter.runs} (${batter.balls}) · 4s ${batter.fours} · 6s ${batter.sixes} · SR ${batter.strikeRate.toFixed(1)}`
                          : '—'}
                      </span>
                    </div>
                  )
                })}
                {retiredBatters.map((batter) => (
                  <div
                    key={batter.playerId}
                    className="flex items-center justify-between gap-2 rounded-control border border-border border-dashed px-3 py-2"
                  >
                    <span className="min-w-0 truncate text-body text-muted">
                      {playerName(batter.playerId)} · retired hurt
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => returnMutation.mutate(batter.playerId)}
                    >
                      Return
                    </Button>
                  </div>
                ))}

                <h2 className="mt-2 text-section-title font-semibold text-foreground">
                  Bowling
                </h2>
                <div className="flex items-center justify-between gap-2 rounded-control border border-border px-3 py-2">
                  <span className="min-w-0 truncate text-body font-medium text-foreground">
                    {playerName(effectiveBowlerId || nextBall?.bowlerId)}
                  </span>
                  <span className="shrink-0 text-caption tabular-nums text-muted">
                    {bowlerState
                      ? `${bowlerState.balls} balls · ${bowlerState.runs} runs · ${bowlerState.wickets} wkts · eco ${bowlerState.economy.toFixed(2)}`
                      : '—'}
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="flex flex-col gap-3 p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-section-title font-semibold text-foreground">
                    This over ({state.currentOverNumber || nextBall?.over || 0})
                  </h2>
                  <span className="text-caption text-muted">
                    Run rate {state.runRate.toFixed(2)}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5" aria-label="This over">
                  {state.currentOver.length === 0 ? (
                    <span className="text-caption text-muted">
                      No deliveries in this over yet.
                    </span>
                  ) : (
                    state.currentOver.map((token, index) => (
                      <span
                        key={`${index}-${token}`}
                        className="inline-flex min-w-8 items-center justify-center rounded-full border border-border bg-divider px-2 py-1 text-caption font-semibold text-foreground"
                      >
                        {token}
                      </span>
                    ))
                  )}
                </div>

                <h3 className="text-caption font-semibold uppercase tracking-wide text-muted">
                  Recent deliveries
                </h3>
                {recentBalls.length === 0 ? (
                  <p className="text-caption text-muted">
                    No deliveries recorded yet.
                  </p>
                ) : (
                  <ul className="flex max-h-56 flex-col gap-1 overflow-y-auto pr-1">
                    {recentBalls.map((ball) => (
                      <li
                        key={ball.ballId}
                        className="flex items-center justify-between gap-2 rounded-control border border-border px-2.5 py-1.5"
                      >
                        <span className="text-caption tabular-nums text-muted">
                          {ball.label}
                        </span>
                        <span className="inline-flex min-w-7 items-center justify-center rounded-full bg-divider px-2 py-0.5 text-caption font-semibold text-foreground">
                          {ball.token}
                        </span>
                        <span className="flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-caption"
                            disabled={busy}
                            onClick={() => {
                              setEditTarget(ball)
                              setEditRuns('0')
                              setEditNote('')
                            }}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-caption text-danger"
                            disabled={busy}
                            onClick={() => {
                              setVoidTarget(ball)
                              setVoidReason('')
                            }}
                          >
                            Void
                          </Button>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardContent className="flex flex-col gap-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-section-title font-semibold text-foreground">
                  Record a delivery
                </h2>
                <div className="w-full max-w-72">
                  <Select
                    label="Bowler"
                    value={effectiveBowlerId}
                    onValueChange={(value) => setBowlerOverride(value)}
                    disabled={busy || inningsComplete || !nextBall}
                    options={ctx.bowlerOptions.map((option) => ({
                      value: option.playerId,
                      label: `${playerName(option.playerId)} · ${option.figures.overs} ov, ${option.figures.runs}-${option.figures.wickets}${
                        option.eligible
                          ? ''
                          : ` (${option.reason ?? 'ineligible'})`
                      }`,
                      disabled: !option.eligible,
                    }))}
                  />
                </div>
              </div>

              <div
                className="flex flex-col gap-2"
                role="group"
                aria-labelledby="runs-label"
              >
                <h3
                  id="runs-label"
                  className="text-caption font-semibold uppercase tracking-wide text-muted"
                >
                  Runs off bat
                </h3>
                <div className="flex flex-wrap gap-2">
                  {RUN_OPTIONS.map((option) => (
                    <Button
                      key={option}
                      type="button"
                      size="sm"
                      className="w-12"
                      variant={runs === option ? 'primary' : 'outline'}
                      aria-pressed={runs === option}
                      disabled={busy || inningsComplete || extraType === 'wide'}
                      onClick={() => setRuns(option)}
                    >
                      {option}
                    </Button>
                  ))}
                </div>
              </div>

              <div
                className="flex flex-col gap-2"
                role="group"
                aria-labelledby="extras-label"
              >
                <h3
                  id="extras-label"
                  className="text-caption font-semibold uppercase tracking-wide text-muted"
                >
                  Extras
                </h3>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={extraType === null ? 'primary' : 'outline'}
                    aria-pressed={extraType === null}
                    disabled={busy || inningsComplete}
                    onClick={() => setExtraType(null)}
                  >
                    None
                  </Button>
                  {EXTRA_OPTIONS.map((option) => (
                    <Button
                      key={option.value}
                      type="button"
                      size="sm"
                      variant={
                        extraType === option.value ? 'primary' : 'outline'
                      }
                      aria-pressed={extraType === option.value}
                      disabled={busy || inningsComplete}
                      onClick={() => {
                        setExtraType(option.value)
                        setExtraRuns(1)
                        if (option.value === 'wide') setRuns(0)
                      }}
                    >
                      {option.label}
                    </Button>
                  ))}
                </div>
                {extraType !== null && RUNNING_EXTRAS.has(extraType) ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-caption text-muted">Extra runs</span>
                    {[1, 2, 3, 4].map((option) => (
                      <Button
                        key={option}
                        type="button"
                        size="sm"
                        className="w-10"
                        variant={extraRuns === option ? 'primary' : 'outline'}
                        aria-pressed={extraRuns === option}
                        disabled={busy}
                        onClick={() => setExtraRuns(option)}
                      >
                        {option}
                      </Button>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="flex flex-col gap-2">
                <Checkbox
                  label="Wicket"
                  description="A batter is given out."
                  checked={isWicket}
                  onCheckedChange={(checked) => setIsWicket(checked === true)}
                  disabled={busy || inningsComplete}
                />
                {isWicket ? (
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Select
                      label="Dismissal"
                      value={wicketKind}
                      onValueChange={(value) =>
                        setWicketKind(value as WicketKind)
                      }
                      options={WICKET_OPTIONS}
                      disabled={busy}
                    />
                    <Select
                      label="Dismissed batter"
                      value={dismissedId || creaseStrikerId || ''}
                      onValueChange={(value) => setDismissedId(value)}
                      options={[
                        ...(creaseStrikerId
                          ? [
                              {
                                value: creaseStrikerId,
                                label: `${playerName(creaseStrikerId)} (striker)`,
                              },
                            ]
                          : []),
                        ...(creaseNonStrikerId
                          ? [
                              {
                                value: creaseNonStrikerId,
                                label: `${playerName(creaseNonStrikerId)} (non-striker)`,
                              },
                            ]
                          : []),
                      ]}
                      disabled={busy}
                    />
                    {FIELDER_KINDS.has(wicketKind) ? (
                      <Select
                        label="Fielder"
                        value={fielderId}
                        onValueChange={(value) => setFielderId(value)}
                        options={[
                          { value: '', label: 'Uncredited' },
                          ...ctx.bowlerOptions.map((option) => ({
                            value: option.playerId,
                            label: playerName(option.playerId),
                          })),
                        ]}
                        disabled={busy}
                      />
                    ) : null}
                    <Select
                      label="Next batter"
                      value={nextBatterId}
                      onValueChange={(value) => setNextBatterId(value)}
                      options={[
                        { value: '', label: 'Auto (batting order)' },
                        ...(ctx.nextBatterOptions ?? []).map((playerId) => ({
                          value: playerId,
                          label: playerName(playerId),
                        })),
                      ]}
                      disabled={busy}
                    />
                  </div>
                ) : null}
              </div>

              <Input
                label="Commentary (optional)"
                placeholder="e.g. Punched off the back foot for one"
                value={commentary}
                onChange={(event) => setCommentary(event.target.value)}
                disabled={busy}
              />

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  disabled={
                    busy || inningsComplete || !effectiveBowlerId || !nextBall
                  }
                  onClick={() => recordBallMutation.mutate()}
                >
                  {recordBallMutation.isPending ? 'Recording…' : 'Record ball'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={
                    busy ||
                    (state.balls === 0 && state.currentOver.length === 0)
                  }
                  onClick={() => undoMutation.mutate()}
                >
                  {undoMutation.isPending ? 'Undoing…' : 'Undo last ball'}
                </Button>
              </div>

              <p className="text-caption text-muted">
                Shortcuts: 0–6 select runs · U undo last ball · S swap strike
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex flex-col gap-4 p-5">
              <h2 className="text-section-title font-semibold text-foreground">
                Between-ball actions
              </h2>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy || inningsComplete || !nextBall}
                  onClick={() => swapMutation.mutate()}
                >
                  Swap strike
                </Button>
                {retiredBatters.length > 0 ? (
                  <span className="text-caption text-muted">
                    Retired:{' '}
                    {retiredBatters
                      .map((b) => playerName(b.playerId))
                      .join(', ')}
                  </span>
                ) : null}
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <Select
                  label="Retire batter"
                  value={retirePlayerId}
                  onValueChange={(value) => setRetirePlayerId(value)}
                  disabled={busy || inningsComplete || !nextBall}
                  options={[
                    { value: '', label: 'Select a batter' },
                    ...(creaseStrikerId
                      ? [
                          {
                            value: creaseStrikerId,
                            label: playerName(creaseStrikerId),
                          },
                        ]
                      : []),
                    ...(creaseNonStrikerId
                      ? [
                          {
                            value: creaseNonStrikerId,
                            label: playerName(creaseNonStrikerId),
                          },
                        ]
                      : []),
                  ]}
                />
                <Checkbox
                  label="Intends to return"
                  description="Returns at the next wicket."
                  checked={retireReturns}
                  onCheckedChange={(checked) =>
                    setRetireReturns(checked === true)
                  }
                  disabled={busy || inningsComplete}
                />
                <Input
                  label="Retirement reason"
                  placeholder="e.g. Hamstring tweak"
                  value={retireReason}
                  onChange={(event) => setRetireReason(event.target.value)}
                  disabled={busy}
                />
              </div>
              <div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy || inningsComplete || !retirePlayerId}
                  onClick={() => retireMutation.mutate()}
                >
                  Retire batter
                </Button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Interruption reason"
                  placeholder="e.g. Rain break — 40 minutes"
                  value={interruptReason}
                  onChange={(event) => setInterruptReason(event.target.value)}
                  disabled={busy || inningsComplete}
                />
                <Input
                  label="Revised target (DLS, optional)"
                  type="number"
                  min={1}
                  placeholder="Leave empty for a plain stoppage"
                  value={interruptTarget}
                  onChange={(event) => setInterruptTarget(event.target.value)}
                  disabled={busy || inningsComplete}
                />
              </div>
              <div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={
                    busy || inningsComplete || interruptReason.trim() === ''
                  }
                  onClick={() => interruptionMutation.mutate()}
                >
                  Record interruption
                </Button>
              </div>
            </CardContent>
          </Card>

          {voidTarget ? (
            <Dialog
              open
              onOpenChange={(open) => {
                if (!open && !voidBallMutation.isPending) setVoidTarget(null)
              }}
            >
              <DialogContent
                role="alertdialog"
                className="max-w-md"
                onInteractOutside={(event) => {
                  if (voidBallMutation.isPending) event.preventDefault()
                }}
              >
                <DialogHeader>
                  <DialogTitle>Void delivery {voidTarget.label}</DialogTitle>
                  <DialogDescription>
                    The ball is kept for the audit trail but removed from the
                    score. Token: {voidTarget.token}.
                  </DialogDescription>
                </DialogHeader>
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="void-reason"
                    className="text-caption font-medium text-foreground"
                  >
                    Reason
                  </label>
                  <textarea
                    id="void-reason"
                    rows={3}
                    value={voidReason}
                    onChange={(event) => setVoidReason(event.target.value)}
                    className="w-full rounded-control border border-input-border bg-surface px-3 py-2 text-body text-foreground transition-colors placeholder:text-muted"
                    placeholder="e.g. Scorer misread the call"
                  />
                </div>
                <DialogFooter>
                  <Button
                    variant="outline"
                    disabled={voidBallMutation.isPending}
                    onClick={() => setVoidTarget(null)}
                  >
                    Back
                  </Button>
                  <Button
                    variant="danger"
                    disabled={
                      voidBallMutation.isPending || voidReason.trim() === ''
                    }
                    onClick={() => voidBallMutation.mutate()}
                  >
                    Void ball
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          ) : null}

          {editTarget ? (
            <Dialog
              open
              onOpenChange={(open) => {
                if (!open && !editBallMutation.isPending) setEditTarget(null)
              }}
            >
              <DialogContent
                role="alertdialog"
                className="max-w-md"
                onInteractOutside={(event) => {
                  if (editBallMutation.isPending) event.preventDefault()
                }}
              >
                <DialogHeader>
                  <DialogTitle>Correct delivery {editTarget.label}</DialogTitle>
                  <DialogDescription>
                    Adjusts runs off the bat; extras and the wicket stay as
                    recorded. The correction is written to the audit trail.
                  </DialogDescription>
                </DialogHeader>
                <div className="flex flex-col gap-3">
                  <Input
                    label="Runs off bat"
                    type="number"
                    min={0}
                    value={editRuns}
                    onChange={(event) => setEditRuns(event.target.value)}
                    disabled={editBallMutation.isPending}
                  />
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="edit-note"
                      className="text-caption font-medium text-foreground"
                    >
                      Note
                    </label>
                    <textarea
                      id="edit-note"
                      rows={2}
                      value={editNote}
                      onChange={(event) => setEditNote(event.target.value)}
                      className="w-full rounded-control border border-input-border bg-surface px-3 py-2 text-body text-foreground transition-colors placeholder:text-muted"
                      placeholder="e.g. That was a single, not a dot"
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button
                    variant="outline"
                    disabled={editBallMutation.isPending}
                    onClick={() => setEditTarget(null)}
                  >
                    Back
                  </Button>
                  <Button
                    disabled={
                      editBallMutation.isPending || editNote.trim() === ''
                    }
                    onClick={() => editBallMutation.mutate()}
                  >
                    Save correction
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          ) : null}

          {overEnd ? (
            <Dialog
              open
              onOpenChange={(open) => {
                if (!open) setOverEnd(null)
              }}
            >
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>End of over {overEnd.over}</DialogTitle>
                  <DialogDescription>
                    Over {overEnd.over} finished with {overEnd.runs} run
                    {overEnd.runs === 1 ? '' : 's'}
                    {overEnd.wickets > 0
                      ? ` and ${overEnd.wickets} wicket${overEnd.wickets === 1 ? '' : 's'}`
                      : ''}
                    . Confirm the bowler for over {overEnd.over + 1}.
                  </DialogDescription>
                </DialogHeader>
                <div
                  className="mt-4 flex flex-col gap-2"
                  role="radiogroup"
                  aria-label="Next bowler"
                >
                  {(ctx?.bowlerOptions ?? []).map((option) => {
                    const selected = overBowlerId === option.playerId
                    return (
                      <button
                        key={option.playerId}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        disabled={!option.eligible}
                        onClick={() => setOverBowlerId(option.playerId)}
                        className={cn(
                          'flex flex-wrap items-center justify-between gap-2 rounded-control border px-4 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                          selected
                            ? 'border-primary bg-primary-tint'
                            : 'border-border bg-surface hover:bg-divider',
                          !option.eligible && 'opacity-60',
                        )}
                      >
                        <span className="text-body font-medium text-foreground">
                          {playerName(option.playerId)}
                        </span>
                        <span className="text-caption tabular-nums text-muted">
                          {option.eligible
                            ? `${option.figures.overs} ov · ${option.figures.runs}-${option.figures.wickets} · eco ${option.figures.economy.toFixed(2)}`
                            : (option.reason ?? 'Unavailable')}
                        </span>
                      </button>
                    )
                  })}
                </div>
                <DialogFooter>
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setBowlerOverride(null)
                      setOverEnd(null)
                    }}
                  >
                    Keep auto pick
                  </Button>
                  <Button
                    onClick={() => {
                      setBowlerOverride(overBowlerId)
                      setOverEnd(null)
                    }}
                  >
                    Start over {overEnd.over + 1}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          ) : null}
        </>
      )}
    </div>
  )
}
