import { useMemo, useState } from 'react'

import { buildCommentaryLine } from '@/engine'
import { EmptyState } from '@/components/ui/empty-state'
import { SegmentedTabs } from '@/components/ui/segmented-tabs'
import type { InningsWithState } from '@/services'
import type { BallEvent, Player } from '@/types/domain'

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'boundaries', label: 'Boundaries' },
  { value: 'wickets', label: 'Wickets' },
  { value: 'overs', label: 'Overs' },
] as const

type CommentaryFilter = (typeof FILTERS)[number]['value']

/**
 * Ball-by-ball commentary feed for one match. Deliveries come from the
 * service layer already sorted oldest-first; voided balls are excluded so
 * corrections never double-report. The "Overs" filter swaps the feed for a
 * per-over digest grouped by innings.
 */
export function BallCommentary({
  ballEvents,
  innings,
  players,
}: {
  ballEvents: BallEvent[]
  innings: InningsWithState[]
  players: Player[]
}) {
  const [filter, setFilter] = useState<CommentaryFilter>('all')

  const nameOf = (playerId: string) =>
    players.find((player) => player.id === playerId)?.name ?? 'Unknown player'

  const teamByInnings = useMemo(() => {
    const map = new Map<string, string>()
    for (const entry of innings) {
      map.set(entry.innings.id, entry.team.shortName || entry.team.name)
    }
    return map
  }, [innings])

  const active = useMemo(
    () => ballEvents.filter((event) => !event.isVoided),
    [ballEvents],
  )

  const lines = useMemo(() => {
    const source =
      filter === 'boundaries'
        ? active.filter((event) => !event.isWicket && event.runsOffBat >= 4)
        : filter === 'wickets'
          ? active.filter((event) => event.isWicket)
          : active
    return source.slice().reverse()
  }, [active, filter])

  const overDigests = useMemo(() => {
    if (filter !== 'overs') return []
    const byInnings = new Map<string, BallEvent[]>()
    for (const event of active) {
      const list = byInnings.get(event.inningsId) ?? []
      list.push(event)
      byInnings.set(event.inningsId, list)
    }
    const digests: Array<{ key: string; label: string; rows: string[] }> = []
    for (const entry of innings) {
      const events = byInnings.get(entry.innings.id)
      if (!events || events.length === 0) continue
      const maxOver = events.reduce(
        (max, event) => Math.max(max, event.over),
        0,
      )
      const rows: string[] = []
      let cumulative = 0
      for (let over = 1; over <= maxOver; over += 1) {
        const inOver = events.filter((event) => event.over === over)
        if (inOver.length === 0) continue
        const runs = inOver.reduce((sum, event) => sum + event.totalRuns, 0)
        const wickets = inOver.filter((event) => event.isWicket).length
        cumulative += runs
        rows.push(
          `Over ${over}: ${runs} run${runs === 1 ? '' : 's'}${
            wickets > 0 ? `, ${wickets} wicket${wickets === 1 ? '' : 's'}` : ''
          } · ${cumulative} total`,
        )
      }
      digests.push({
        key: entry.innings.id,
        label: teamByInnings.get(entry.innings.id) ?? entry.team.name,
        rows,
      })
    }
    return digests
  }, [active, filter, innings, teamByInnings])

  if (active.length === 0) {
    return (
      <EmptyState
        title="No commentary yet"
        description="Ball-by-ball commentary appears as deliveries are recorded."
      />
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <SegmentedTabs
        value={filter}
        onValueChange={(value) => setFilter(value as CommentaryFilter)}
        tabs={[...FILTERS]}
        ariaLabel="Commentary filters"
      />
      {filter === 'overs' ? (
        <div className="flex flex-col gap-4">
          {overDigests.map((group) => (
            <section
              key={group.key}
              aria-label={`${group.label} over digest`}
              className="rounded-control border border-border bg-surface p-4"
            >
              <h3 className="text-body font-semibold text-foreground">
                {group.label}
              </h3>
              <ul className="mt-2 flex flex-col gap-1 text-caption tabular-nums text-muted">
                {group.rows.map((row) => (
                  <li key={row}>{row}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : lines.length === 0 ? (
        <EmptyState
          title="Nothing here yet"
          description="No deliveries match this filter so far."
        />
      ) : (
        <ul className="flex flex-col gap-1.5" aria-label="Commentary feed">
          {lines.map((event) => (
            <li
              key={event.id}
              className="rounded-control border border-border bg-surface px-4 py-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-caption font-semibold text-muted">
                  {teamByInnings.get(event.inningsId) ?? ''}
                </span>
                {event.isWicket ? (
                  <span className="text-caption font-semibold text-danger">
                    WICKET
                  </span>
                ) : null}
              </div>
              <p className="mt-0.5 text-body tabular-nums text-foreground">
                {event.commentary ?? buildCommentaryLine(event, nameOf)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
