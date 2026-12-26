import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'

import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { ErrorState } from '@/components/ui/error-state'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/components/ui/toast'
import { useTimeZone } from '@/features/settings/settings-context'
import { formatMatchStart, formatRelativeTime } from '@/lib/date'
import { cn } from '@/lib/utils'
import {
  getServices,
  type MatchDetail,
  type PublishResultInput,
} from '@/services'
import type { ResultType } from '@/types/domain'

const RESULT_TYPE_OPTIONS = [
  { value: '', label: 'Auto (derive from scores)' },
  { value: 'won-runs', label: 'Won by runs' },
  { value: 'won-wickets', label: 'Won by wickets' },
  { value: 'won-innings', label: 'Won by innings' },
  { value: 'tie', label: 'Tied' },
  { value: 'super-over', label: 'Super over' },
  { value: 'draw', label: 'Draw' },
  { value: 'no-result', label: 'No result' },
]

const MARGIN_UNITS: Partial<Record<ResultType, string>> = {
  'won-runs': 'runs',
  'won-wickets': 'wickets',
  'won-innings': 'innings',
}

function formatMargin(margin: number, resultType?: ResultType): string {
  const unit = resultType ? MARGIN_UNITS[resultType] : undefined
  return unit ? `${margin} ${unit}` : String(margin)
}

function ResultEditor({
  detail,
  onPublished,
  onCancel,
}: {
  detail: MatchDetail
  onPublished: () => void
  onCancel: () => void
}) {
  const { match, result, teamA, teamB, players } = detail
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const [resultText, setResultText] = useState(
    match.resultText ?? result?.description ?? '',
  )
  const [winner, setWinner] = useState(match.winnerTeamId ?? '')
  const [margin, setMargin] = useState(
    match.resultMargin == null ? '' : String(match.resultMargin),
  )
  const [resultType, setResultType] = useState(match.resultType ?? '')
  const [playerOfMatch, setPlayerOfMatch] = useState(
    match.playerOfMatchId ?? '',
  )

  const publishMutation = useMutation({
    mutationFn: () => {
      const input: PublishResultInput = {
        resultText: resultText.trim(),
        winnerTeamId: winner,
        playerOfMatchId: playerOfMatch,
        ...(resultType ? { resultType: resultType as ResultType } : {}),
        ...(margin !== '' ? { resultMargin: Number(margin) } : {}),
      }
      return getServices().matches.publishResult(match.id, input)
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<MatchDetail>(['match', match.id], (old) =>
        old ? { ...old, match: updated } : old,
      )
      void queryClient.invalidateQueries({ queryKey: ['matches'] })
      void queryClient.invalidateQueries({ queryKey: ['notifications'] })
      void queryClient.invalidateQueries({ queryKey: ['activity'] })
      toast({
        title: 'Result published',
        description: match.notifyFollowers
          ? 'Followers were notified.'
          : undefined,
        variant: 'success',
      })
      onPublished()
    },
    onError: (err) =>
      toast({
        title: 'Could not publish result',
        description: err instanceof Error ? err.message : undefined,
        variant: 'danger',
      }),
  })

  return (
    <Card>
      <CardContent className="flex flex-col gap-4 p-5">
        <h2 className="text-section-title font-semibold text-foreground">
          {match.resultPublishedAt ? 'Amend result' : 'Result'}
        </h2>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="result-text"
            className="text-caption font-medium text-foreground"
          >
            Result text
          </label>
          <textarea
            id="result-text"
            rows={2}
            value={resultText}
            onChange={(event) => setResultText(event.target.value)}
            className="w-full rounded-control border border-input-border bg-surface px-3 py-2 text-body text-foreground transition-colors placeholder:text-muted"
            placeholder="e.g. Titans CC won by 15 runs"
          />
          <p className="text-caption text-muted">
            Shown on the public match card once published.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Winner"
            value={winner}
            onValueChange={(value) => setWinner(value)}
            options={[
              { value: '', label: 'No winner (tie or no result)' },
              { value: teamA.id, label: teamA.name },
              { value: teamB.id, label: teamB.name },
            ]}
          />
          <Select
            label="Result type"
            value={resultType}
            onValueChange={(value) => setResultType(value)}
            options={RESULT_TYPE_OPTIONS}
          />
          <Input
            label="Margin"
            type="number"
            min={0}
            hint="Runs, wickets or innings depending on the result type."
            value={margin}
            onChange={(event) => setMargin(event.target.value)}
            disabled={winner === ''}
          />
          <Select
            label="Player of the match"
            value={playerOfMatch}
            onValueChange={(value) => setPlayerOfMatch(value)}
            options={[
              { value: '', label: 'Not awarded' },
              ...players.map((player) => ({
                value: player.id,
                label: player.name,
              })),
            ]}
          />
        </div>

        {match.notifyFollowers ? (
          <p className="text-caption text-muted">
            Followers are notified when the result is published.
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <Button
            disabled={publishMutation.isPending || resultText.trim() === ''}
            onClick={() => publishMutation.mutate()}
          >
            {publishMutation.isPending
              ? 'Publishing…'
              : match.resultPublishedAt
                ? 'Republish result'
                : 'Publish result'}
          </Button>
          <Button
            variant="ghost"
            onClick={onCancel}
            disabled={publishMutation.isPending}
          >
            Cancel
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

/**
 * Result publishing flow for a completed match: review the derived outcome,
 * amend winner, margin, type, text and player of the match, then publish
 * (or republish) the result to followers.
 */
export function MatchResultPage() {
  const { matchId } = useParams<{ matchId: string }>()
  const timeZone = useTimeZone()
  const [amending, setAmending] = useState(false)
  const [publishCount, setPublishCount] = useState(0)
  const summaryHeadingRef = useRef<HTMLHeadingElement>(null)

  // After publishing, the focused "Republish" button unmounts; move focus to
  // the summary heading so keyboard and screen-reader users keep their place.
  useEffect(() => {
    if (publishCount > 0) summaryHeadingRef.current?.focus()
  }, [publishCount])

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
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <Link
        to={`/app/matches/${matchId ?? ''}`}
        data-no-print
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
          aria-label="Loading result"
        >
          <Skeleton className="h-28" />
          <Skeleton className="h-48" />
        </div>
      ) : error || !detail ? (
        <ErrorState
          message={
            error instanceof Error ? error.message : 'Could not load the match.'
          }
          onRetry={() => refetch()}
        />
      ) : detail.match.status === 'completed' ? (
        detail.match.resultPublishedAt && !amending ? (
          <Card>
            <CardContent className="flex flex-col gap-3 p-5">
              <div className="flex flex-wrap items-center gap-2">
                <h1
                  ref={summaryHeadingRef}
                  tabIndex={-1}
                  className="text-title font-semibold text-foreground"
                >
                  Match result
                </h1>
                <Badge variant="success">Published</Badge>
              </div>
              <p className="text-section-title font-semibold text-foreground">
                {detail.match.resultText ?? detail.result?.description}
              </p>
              <dl className="grid gap-x-6 gap-y-2 text-body sm:grid-cols-2">
                <div className="flex flex-col">
                  <dt className="text-caption text-muted">Winner</dt>
                  <dd className="text-foreground">
                    {detail.match.winnerTeamId
                      ? (detail.match.winnerTeamId === detail.teamA.id
                          ? detail.teamA
                          : detail.teamB
                        ).name
                      : 'No winner (tie or no result)'}
                  </dd>
                </div>
                {detail.match.resultMargin != null ? (
                  <div className="flex flex-col">
                    <dt className="text-caption text-muted">Margin</dt>
                    <dd className="text-foreground">
                      {formatMargin(
                        detail.match.resultMargin,
                        detail.match.resultType,
                      )}
                    </dd>
                  </div>
                ) : null}
                {detail.match.playerOfMatchId ? (
                  <div className="flex flex-col">
                    <dt className="text-caption text-muted">
                      Player of the match
                    </dt>
                    <dd className="text-foreground">
                      {detail.players.find(
                        (player) => player.id === detail.match.playerOfMatchId,
                      )?.name ?? '—'}
                    </dd>
                  </div>
                ) : null}
                <div className="flex flex-col">
                  <dt className="text-caption text-muted">Published</dt>
                  <dd className="text-foreground">
                    {formatRelativeTime(detail.match.resultPublishedAt)}
                    {' · '}
                    {formatMatchStart(detail.match.resultPublishedAt, timeZone)}
                  </dd>
                </div>
              </dl>
              {detail.match.notifyFollowers ? (
                <p className="text-caption text-muted">
                  Followers were notified about this result.
                </p>
              ) : null}
              <div className="flex flex-wrap items-center gap-2" data-no-print>
                <Button variant="outline" onClick={() => setAmending(true)}>
                  Amend result
                </Button>
                <Link
                  to={`/app/matches/${detail.match.id}/score`}
                  className={buttonVariants({ variant: 'outline', size: 'sm' })}
                >
                  Correct a ball
                </Link>
                <Button variant="outline" onClick={() => window.print()}>
                  Print / Save PDF
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="flex flex-col gap-4">
            <header>
              <h1 className="text-title font-semibold text-foreground">
                Match result
              </h1>
              <p className="mt-1 text-body text-muted">
                {detail.match.resultText ??
                  detail.result?.description ??
                  'Review the outcome, then publish it to followers.'}
              </p>
            </header>
            <ResultEditor
              detail={detail}
              onPublished={() => {
                setAmending(false)
                setPublishCount((count) => count + 1)
              }}
              onCancel={() => setAmending(false)}
            />
          </div>
        )
      ) : detail.match.status === 'abandoned' ||
        detail.match.status === 'cancelled' ? (
        <Card>
          <CardContent className="flex flex-col gap-3 p-5">
            <h1 className="text-title font-semibold text-foreground">
              Match {detail.match.status}
            </h1>
            {detail.match.abandonReason ? (
              <p className="text-body text-muted">
                Reason: {detail.match.abandonReason}
              </p>
            ) : null}
            <p className="text-caption text-muted">
              No result can be published for this match.
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="flex flex-col gap-3 p-5">
            <h1 className="text-title font-semibold text-foreground">
              Result pending
            </h1>
            <p className="text-body text-muted">
              The result flow opens when the match is complete.
            </p>
            {detail.match.status === 'live' ||
            detail.match.status === 'innings-break' ? (
              <div>
                <Link
                  to={`/app/matches/${detail.match.id}/score`}
                  className={buttonVariants({ variant: 'outline', size: 'sm' })}
                >
                  Open scoring console
                </Link>
              </div>
            ) : null}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
