import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Select } from '@/components/ui/select'
import { useToast } from '@/components/ui/toast'
import { useAuth } from '@/features/auth/auth-context'
import { getServices, type InningsWithState } from '@/services'
import type { ExtraType, Player, WicketKind } from '@/types/domain'

const RUN_OPTIONS = [0, 1, 2, 3, 4, 6]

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

function playerName(players: Player[], id: string | null | undefined): string {
  if (!id) return '—'
  return players.find((player) => player.id === id)?.name ?? 'Unknown player'
}

export function ScoringPanel({
  matchId,
  innings,
  players,
}: {
  matchId: string
  innings: InningsWithState
  players: Player[]
}) {
  const { session } = useAuth()
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const [runs, setRuns] = useState(0)
  const [extraType, setExtraType] = useState<ExtraType | null>(null)
  const [extraRuns, setExtraRuns] = useState(1)
  const [isWicket, setIsWicket] = useState(false)
  const [wicketKind, setWicketKind] = useState<WicketKind>('bowled')

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['match', matchId] })
    queryClient.invalidateQueries({ queryKey: ['matches'] })
  }

  const recordBall = useMutation({
    mutationFn: () =>
      getServices().scoring.recordBall({
        inningsId: innings.innings.id,
        runsOffBat: runs,
        extraType: extraType ?? undefined,
        extraRuns:
          extraType && RUNNING_EXTRAS.has(extraType) ? extraRuns : undefined,
        isWicket,
        wicketKind: isWicket ? wicketKind : undefined,
        recordedByUserId: session?.user.id,
      }),
    onSuccess: () => {
      setRuns(0)
      setExtraType(null)
      setExtraRuns(1)
      setIsWicket(false)
      setWicketKind('bowled')
      invalidate()
      toast({ title: 'Ball recorded', variant: 'success' })
    },
    onError: (error) => {
      toast({
        title: 'Could not record ball',
        description:
          error instanceof Error ? error.message : 'Please try again.',
        variant: 'danger',
      })
    },
  })

  const undo = useMutation({
    mutationFn: () => getServices().scoring.undoLastBall(innings.innings.id),
    onSuccess: () => {
      invalidate()
      toast({ title: 'Last ball undone' })
    },
    onError: (error) => {
      toast({
        title: 'Could not undo',
        description:
          error instanceof Error ? error.message : 'Please try again.',
        variant: 'danger',
      })
    },
  })

  const canScore = session?.role === 'admin' || session?.role === 'scorer'
  if (!canScore || innings.state.isComplete) return null

  const busy = recordBall.isPending || undo.isPending
  const isWide = extraType === 'wide'
  const { state } = innings

  return (
    <Card>
      <CardContent className="flex flex-col gap-5 p-5">
        <div aria-live="polite" className="flex flex-col gap-1">
          <h2 className="text-section-title font-semibold text-foreground">
            Live scoring
          </h2>
          <p className="text-caption text-muted">
            Over {state.currentOverNumber} · Striker:{' '}
            {playerName(players, innings.currentStrikerId)} · Non-striker:{' '}
            {playerName(players, innings.currentNonStrikerId)}
          </p>
          <p className="text-caption text-muted">
            Bowling: {playerName(players, innings.currentBowlerId)}
          </p>
        </div>

        <div
          className="flex flex-col gap-2"
          role="group"
          aria-labelledby="scoring-runs-label"
        >
          <h3
            id="scoring-runs-label"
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
                disabled={busy || isWide}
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
          aria-labelledby="scoring-extras-label"
        >
          <h3
            id="scoring-extras-label"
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
              disabled={busy}
              onClick={() => setExtraType(null)}
            >
              None
            </Button>
            {EXTRA_OPTIONS.map((option) => (
              <Button
                key={option.value}
                type="button"
                size="sm"
                variant={extraType === option.value ? 'primary' : 'outline'}
                aria-pressed={extraType === option.value}
                disabled={busy}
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
            description="The striker is given out."
            checked={isWicket}
            onCheckedChange={(checked) => setIsWicket(checked === true)}
            disabled={busy}
          />
          {isWicket ? (
            <Select
              className="max-w-64"
              label="Dismissal"
              value={wicketKind}
              onValueChange={(value) => setWicketKind(value as WicketKind)}
              options={WICKET_OPTIONS}
              disabled={busy}
            />
          ) : null}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            disabled={busy}
            onClick={() => recordBall.mutate()}
          >
            {recordBall.isPending ? 'Recording…' : 'Record ball'}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => undo.mutate()}
          >
            {undo.isPending ? 'Undoing…' : 'Undo last ball'}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
