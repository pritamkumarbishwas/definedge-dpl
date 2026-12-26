import { X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { Player } from '@/types/domain'

import type { TeamSquad } from './squad-utils'

export function SquadPicker({
  teamId,
  teamName,
  roster,
  squad,
  error,
  onToggle,
  onCaptain,
  onKeeper,
}: {
  teamId: string
  teamName: string
  roster: Player[] | undefined
  squad: TeamSquad
  error?: string
  onToggle: (teamId: string, playerId: string) => void
  onCaptain: (teamId: string, playerId: string) => void
  onKeeper: (teamId: string, playerId: string) => void
}) {
  const rosterFull = squad.xi.length >= 11 && squad.bench.length >= 4
  const stillToPick = Math.max(0, 11 - squad.xi.length)
  return (
    <section
      aria-label={`${teamName} squad`}
      className="flex min-w-0 flex-col gap-3 rounded-card border border-border bg-surface p-4"
    >
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-section-title font-semibold text-foreground">
          {teamName}
        </h3>
        <p className="text-caption text-muted" aria-live="polite">
          XI {squad.xi.length}/11 · Bench {squad.bench.length}/4
        </p>
      </header>

      {error ? (
        <p role="alert" className="text-caption text-danger">
          {error}
        </p>
      ) : null}

      <div
        className="flex flex-col gap-1.5"
        aria-label={`${teamName} starting XI`}
      >
        {stillToPick > 0 ? (
          <p className="text-caption text-muted" aria-live="polite">
            Pick {stillToPick} more {stillToPick === 1 ? 'player' : 'players'}
            {squad.xi.length === 0 ? ' to build the batting order.' : '.'}
          </p>
        ) : null}
        <ol className="flex flex-col gap-1.5">
          {squad.xi.map((playerId, index) => {
            const player = roster?.find((entry) => entry.id === playerId)
            const name = player?.name ?? playerId
            return (
              <li
                key={playerId}
                className="flex items-center gap-2 rounded-control border border-border px-2 py-1.5"
              >
                <span className="w-6 shrink-0 text-center text-caption tabular-nums text-muted">
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1 truncate text-body font-medium text-foreground">
                  {name}
                </span>
                <Button
                  size="sm"
                  variant={squad.captainId === playerId ? 'primary' : 'outline'}
                  className="h-7 px-2 text-caption"
                  aria-pressed={squad.captainId === playerId}
                  aria-label={`Set ${name} as captain`}
                  onClick={() => onCaptain(teamId, playerId)}
                >
                  C
                </Button>
                <Button
                  size="sm"
                  variant={squad.keeperId === playerId ? 'primary' : 'outline'}
                  className="h-7 px-2 text-caption"
                  aria-pressed={squad.keeperId === playerId}
                  aria-label={`Set ${name} as wicket-keeper`}
                  onClick={() => onKeeper(teamId, playerId)}
                >
                  WK
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2"
                  aria-label={`Remove ${name} from the XI`}
                  onClick={() => onToggle(teamId, playerId)}
                >
                  <X className="size-3.5" aria-hidden="true" />
                </Button>
              </li>
            )
          })}
        </ol>
      </div>

      {squad.bench.length > 0 ? (
        <div
          className="flex flex-wrap gap-1.5"
          aria-label={`${teamName} bench`}
        >
          {squad.bench.map((playerId) => {
            const player = roster?.find((entry) => entry.id === playerId)
            const name = player?.name ?? playerId
            return (
              <span
                key={playerId}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-divider px-2.5 py-1 text-caption text-foreground"
              >
                {name}
                <button
                  type="button"
                  onClick={() => onToggle(teamId, playerId)}
                  aria-label={`Remove ${name} from the bench`}
                  className="rounded-full text-muted transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
                >
                  <X className="size-3" aria-hidden="true" />
                </button>
              </span>
            )
          })}
        </div>
      ) : null}

      <div
        className="flex max-h-64 flex-col gap-1 overflow-y-auto pr-1"
        aria-label={`${teamName} roster`}
      >
        {(roster ?? []).map((player) => {
          const xiIndex = squad.xi.indexOf(player.id)
          const onBench = squad.bench.includes(player.id)
          const selected = xiIndex >= 0 || onBench
          return (
            <button
              key={player.id}
              type="button"
              onClick={() => onToggle(teamId, player.id)}
              disabled={!selected && rosterFull}
              aria-pressed={selected}
              className={cn(
                'flex w-full items-center justify-between gap-2 rounded-control border px-2.5 py-1.5 text-left text-caption transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary',
                selected
                  ? 'border-primary/40 bg-primary-tint'
                  : 'border-border hover:border-primary/40',
                !selected && rosterFull && 'opacity-50',
              )}
            >
              <span className="flex min-w-0 flex-col">
                <span className="truncate font-medium text-foreground">
                  {player.name}
                </span>
                <span className="text-muted">{player.role}</span>
              </span>
              <span className="shrink-0 tabular-nums text-muted">
                {xiIndex >= 0 ? `XI #${xiIndex + 1}` : onBench ? 'Bench' : ''}
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
