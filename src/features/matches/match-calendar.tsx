import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo } from 'react'
import { useNavigate } from 'react-router'

import { Button } from '@/components/ui/button'
import { formatMatchStart, todayInTimeZone } from '@/lib/date'
import { cn } from '@/lib/utils'
import type { MatchListItem } from '@/services'
import type { MatchStatus } from '@/types/domain'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const

const MONTH_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  month: 'long',
  year: 'numeric',
})

const STATUS_DOT: Record<MatchStatus, string> = {
  scheduled: 'bg-info',
  'toss-done': 'bg-info',
  live: 'bg-danger',
  'innings-break': 'bg-danger',
  completed: 'bg-success',
  abandoned: 'bg-muted',
  cancelled: 'bg-muted',
}

function shiftMonth(month: string, delta: number): string {
  const [year, num] = month.split('-').map(Number)
  const shifted = new Date(Date.UTC(year ?? 1970, (num ?? 1) - 1 + delta, 1))
  return `${shifted.getUTCFullYear()}-${String(
    shifted.getUTCMonth() + 1,
  ).padStart(2, '0')}`
}

export interface MatchCalendarProps {
  rows: MatchListItem[]
  /** Month key "YYYY-MM" currently displayed. */
  month: string
  onMonthChange: (month: string) => void
  timeZone: string
}

/**
 * Month-grid calendar over the filtered match rows. Each delivery day that
 * has matches renders a chip linking to the match detail page.
 */
export function MatchCalendar({
  rows,
  month,
  onMonthChange,
  timeZone,
}: MatchCalendarProps) {
  const navigate = useNavigate()
  const [year, monthNumber] = month.split('-').map(Number)
  const safeYear = year ?? 1970
  const safeMonth = monthNumber ?? 1

  const label = MONTH_FORMATTER.format(
    new Date(Date.UTC(safeYear, safeMonth - 1, 1)),
  )
  const leadingBlanks = new Date(
    Date.UTC(safeYear, safeMonth - 1, 1),
  ).getUTCDay()
  const daysInMonth = new Date(Date.UTC(safeYear, safeMonth, 0)).getUTCDate()
  const today = todayInTimeZone(timeZone)

  const byDate = useMemo(() => {
    const map = new Map<string, MatchListItem[]>()
    for (const row of rows) {
      const list = map.get(row.match.date)
      if (list) list.push(row)
      else map.set(row.match.date, [row])
    }
    return map
  }, [rows])

  const cells: Array<number | null> = [
    ...Array.from({ length: leadingBlanks }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ]

  const monthHasMatches = rows.some((row) => row.match.date.startsWith(month))

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="icon"
          className="size-9"
          onClick={() => onMonthChange(shiftMonth(month, -1))}
          aria-label="Previous month"
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
        </Button>
        <h2
          className="min-w-44 text-center text-section-title font-semibold text-foreground"
          aria-live="polite"
        >
          {label}
        </h2>
        <Button
          variant="outline"
          size="icon"
          className="size-9"
          onClick={() => onMonthChange(shiftMonth(month, 1))}
          aria-label="Next month"
        >
          <ChevronRight className="size-4" aria-hidden="true" />
        </Button>
        {!today.startsWith(month) ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onMonthChange(today.slice(0, 7))}
          >
            Today
          </Button>
        ) : null}
      </div>

      <div className="overflow-x-auto pb-1">
        <div
          className="grid min-w-[40rem] grid-cols-7 gap-1.5"
          aria-label={`Matches in ${label}`}
        >
          {WEEKDAYS.map((day) => (
            <div
              key={day}
              className="pb-1 text-center text-caption font-semibold uppercase text-muted"
              aria-hidden="true"
            >
              {day}
            </div>
          ))}
          {cells.map((day, index) => {
            if (day == null) {
              return <div key={`blank-${index}`} aria-hidden="true" />
            }
            const dateKey = `${month}-${String(day).padStart(2, '0')}`
            const dayRows = byDate.get(dateKey) ?? []
            const isToday = dateKey === today
            return (
              <div
                key={dateKey}
                className={cn(
                  'flex min-h-24 flex-col gap-1 rounded-md border p-1.5',
                  isToday
                    ? 'border-primary/50 bg-primary-tint/40'
                    : 'border-border bg-surface',
                )}
              >
                <span
                  className={cn(
                    'text-caption tabular-nums',
                    isToday ? 'font-semibold text-primary' : 'text-muted',
                  )}
                >
                  {day}
                </span>
                {dayRows.map((row) => (
                  <button
                    key={row.match.id}
                    type="button"
                    onClick={() => navigate(`/app/matches/${row.match.id}`)}
                    aria-label={`${row.teamA.name} versus ${row.teamB.name}, ${formatMatchStart(row.match.startsAt, timeZone)}`}
                    className={cn(
                      'flex w-full items-center gap-1.5 rounded-md border px-1.5 py-1 text-left text-caption transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary',
                      row.match.isDraft
                        ? 'border-dashed border-border'
                        : 'border-border',
                    )}
                  >
                    <span
                      className={cn(
                        'size-1.5 shrink-0 rounded-full',
                        STATUS_DOT[row.match.status],
                      )}
                      aria-hidden="true"
                    />
                    <span className="truncate font-medium text-foreground">
                      {row.teamA.shortName} v {row.teamB.shortName}
                    </span>
                    <span className="ml-auto shrink-0 tabular-nums text-muted">
                      {row.match.startTime}
                    </span>
                  </button>
                ))}
              </div>
            )
          })}
        </div>
      </div>

      {!monthHasMatches ? (
        <p className="text-caption text-muted">No matches in {label}.</p>
      ) : null}
    </div>
  )
}
