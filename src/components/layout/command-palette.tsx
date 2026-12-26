import * as DialogPrimitive from '@radix-ui/react-dialog'
import { useQuery } from '@tanstack/react-query'
import {
  Activity,
  Home,
  Search,
  Settings,
  Swords,
  Trophy,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'

import { cn } from '@/lib/utils'
import { getServices } from '@/services'

interface Command {
  id: string
  label: string
  hint?: string
  group: string
  icon: LucideIcon
  keywords?: string
  run: () => void
}

const GROUP_ORDER = [
  'Navigate',
  'Matches',
  'Teams',
  'Players',
  'Tournaments',
] as const

const MAX_PER_GROUP = 8

interface CommandPaletteProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listId = useId()
  const titleId = useId()
  const navigate = useNavigate()

  const { data: matches } = useQuery({
    queryKey: ['matches'],
    queryFn: () => getServices().matches.list(),
    enabled: open,
  })
  const { data: teams } = useQuery({
    queryKey: ['teams'],
    queryFn: () => getServices().teams.list(),
    enabled: open,
  })
  const { data: players } = useQuery({
    queryKey: ['players'],
    queryFn: () => getServices().players.list(),
    enabled: open,
  })
  const { data: tournaments } = useQuery({
    queryKey: ['tournaments'],
    queryFn: () => getServices().tournaments.list(),
    enabled: open,
  })

  const go = useCallback(
    (path: string) => {
      onOpenChange(false)
      setQuery('')
      void navigate(path)
    },
    [onOpenChange, navigate],
  )

  const commands = useMemo<Command[]>(() => {
    const nav: Command[] = [
      {
        id: 'nav-dashboard',
        label: 'Dashboard',
        group: 'Navigate',
        icon: Home,
        keywords: 'home overview',
        run: () => go('/app'),
      },
      {
        id: 'nav-matches',
        label: 'Matches',
        group: 'Navigate',
        icon: Swords,
        keywords: 'fixtures scores',
        run: () => go('/app/matches'),
      },
      {
        id: 'nav-teams',
        label: 'Teams',
        group: 'Navigate',
        icon: Users,
        keywords: 'squads clubs',
        run: () => go('/app/teams'),
      },
      {
        id: 'nav-players',
        label: 'Players',
        group: 'Navigate',
        icon: UserRound,
        keywords: 'roster',
        run: () => go('/app/players'),
      },
      {
        id: 'nav-tournaments',
        label: 'Tournaments',
        group: 'Navigate',
        icon: Trophy,
        keywords: 'series leagues standings',
        run: () => go('/app/tournaments'),
      },
      {
        id: 'nav-activity',
        label: 'Activity',
        group: 'Navigate',
        icon: Activity,
        keywords: 'log history audit',
        run: () => go('/app/activity'),
      },
      {
        id: 'nav-settings',
        label: 'Settings',
        group: 'Navigate',
        icon: Settings,
        keywords: 'preferences timezone',
        run: () => go('/app/settings'),
      },
    ]

    const q = query.trim().toLowerCase()

    const matchCmds: Command[] =
      q.length === 0
        ? []
        : (matches ?? [])
            .filter((entry) => {
              const haystack =
                `${entry.teamA.name} ${entry.teamB.name} ${entry.match.venue ?? ''} ${entry.match.format}`.toLowerCase()
              return haystack.includes(q)
            })
            .slice(0, MAX_PER_GROUP)
            .map((entry) => ({
              id: `match-${entry.match.id}`,
              label: `${entry.teamA.name} vs ${entry.teamB.name}`,
              hint: entry.match.format,
              group: 'Matches',
              icon: Swords,
              keywords: `${entry.teamA.name} ${entry.teamB.name} ${entry.match.venue ?? ''}`,
              run: () => go(`/app/matches/${entry.match.id}`),
            }))

    const teamCmds: Command[] =
      q.length === 0
        ? []
        : (teams ?? [])
            .filter((team) =>
              `${team.name} ${team.shortName} ${team.homeVenue ?? ''}`
                .toLowerCase()
                .includes(q),
            )
            .slice(0, MAX_PER_GROUP)
            .map((team) => ({
              id: `team-${team.id}`,
              label: team.name,
              hint: 'Team',
              group: 'Teams',
              icon: Users,
              keywords: `${team.shortName} ${team.homeVenue ?? ''}`,
              run: () => go(`/app/teams/${team.id}`),
            }))

    const playerCmds: Command[] =
      q.length === 0
        ? []
        : (players ?? [])
            .filter((player) => player.name.toLowerCase().includes(q))
            .slice(0, MAX_PER_GROUP)
            .map((player) => ({
              id: `player-${player.id}`,
              label: player.name,
              hint: 'Player',
              group: 'Players',
              icon: UserRound,
              run: () => go(`/app/players/${player.id}`),
            }))

    const tournamentCmds: Command[] =
      q.length === 0
        ? []
        : (tournaments ?? [])
            .filter((tournament) => tournament.name.toLowerCase().includes(q))
            .slice(0, MAX_PER_GROUP)
            .map((tournament) => ({
              id: `tournament-${tournament.id}`,
              label: tournament.name,
              hint: 'Tournament',
              group: 'Tournaments',
              icon: Trophy,
              run: () => go(`/app/tournaments/${tournament.id}`),
            }))

    const navCmds =
      q.length === 0
        ? nav
        : nav.filter((command) =>
            `${command.label} ${command.keywords ?? ''}`
              .toLowerCase()
              .includes(q),
          )

    return [
      ...navCmds,
      ...matchCmds,
      ...teamCmds,
      ...playerCmds,
      ...tournamentCmds,
    ]
  }, [query, matches, teams, players, tournaments, go])

  useEffect(() => {
    const node = document.getElementById(`cmd-option-${activeIndex}`)
    node?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex])

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((prev) =>
        commands.length === 0 ? 0 : (prev + 1) % commands.length,
      )
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((prev) =>
        commands.length === 0
          ? 0
          : (prev - 1 + commands.length) % commands.length,
      )
    } else if (event.key === 'Enter') {
      event.preventDefault()
      commands[activeIndex]?.run()
    } else if (event.key === 'Home') {
      event.preventDefault()
      setActiveIndex(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      setActiveIndex(Math.max(0, commands.length - 1))
    }
  }

  let flatIndex = -1

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <DialogPrimitive.Content
          aria-labelledby={titleId}
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            setQuery('')
            setActiveIndex(0)
            inputRef.current?.focus()
          }}
          className="fixed left-1/2 top-[12%] z-50 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-card border border-border bg-surface shadow-2xl focus:outline-none"
        >
          <DialogPrimitive.Title className="sr-only" id={titleId}>
            Command palette
          </DialogPrimitive.Title>
          <div className="flex items-center gap-2 border-b border-border px-4 py-3">
            <Search className="size-4 shrink-0 text-muted" aria-hidden="true" />
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setActiveIndex(0)
              }}
              onKeyDown={handleKeyDown}
              role="combobox"
              aria-expanded="true"
              aria-controls={listId}
              aria-activedescendant={
                commands[activeIndex] ? `cmd-option-${activeIndex}` : undefined
              }
              aria-autocomplete="list"
              placeholder="Search pages, teams, players, matches…"
              className="w-full bg-transparent text-body text-foreground outline-none placeholder:text-muted"
            />
          </div>
          <div
            id={listId}
            role="listbox"
            aria-label="Commands"
            className="max-h-80 overflow-y-auto p-2"
          >
            {commands.length === 0 ? (
              <p className="px-3 py-6 text-center text-caption text-muted">
                No matches for “{query}”.
              </p>
            ) : (
              GROUP_ORDER.map((group) => {
                const groupCommands = commands.filter(
                  (command) => command.group === group,
                )
                if (groupCommands.length === 0) return null
                return (
                  <div key={group} className="mb-1 last:mb-0">
                    <p className="px-3 py-1.5 text-caption font-semibold uppercase tracking-wide text-muted">
                      {group}
                    </p>
                    <ul role="group">
                      {groupCommands.map((command) => {
                        flatIndex += 1
                        const index = flatIndex
                        const isActive = index === activeIndex
                        return (
                          <li key={command.id} role="presentation">
                            <button
                              type="button"
                              id={`cmd-option-${index}`}
                              role="option"
                              aria-selected={isActive}
                              tabIndex={-1}
                              onClick={command.run}
                              onMouseMove={() => setActiveIndex(index)}
                              className={cn(
                                'flex w-full items-center gap-3 rounded-control px-3 py-2 text-left text-body transition-colors',
                                isActive
                                  ? 'bg-primary-tint text-foreground'
                                  : 'text-foreground hover:bg-divider',
                              )}
                            >
                              <command.icon
                                className="size-4 shrink-0 text-muted"
                                aria-hidden="true"
                              />
                              <span className="min-w-0 flex-1 truncate">
                                {command.label}
                              </span>
                              {command.hint ? (
                                <span className="shrink-0 text-caption text-muted">
                                  {command.hint}
                                </span>
                              ) : null}
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                )
              })
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
