/**
 * Shared date helpers.
 *
 * Every date in the app is rendered through these functions so the org-wide
 * timezone setting (default Asia/Kolkata) and the DD MMM YYYY format stay
 * consistent. Date-only strings (YYYY-MM-DD, e.g. tournament start dates) are
 * treated as floating local dates and are never shifted by timezone
 * conversion.
 */

export const DEFAULT_TIMEZONE = 'Asia/Kolkata'
export const DATE_FORMAT_LABEL = 'DD MMM YYYY'

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone })
    return true
  } catch {
    return false
  }
}

export function resolveTimeZone(timeZone?: string): string {
  if (timeZone && isValidTimeZone(timeZone)) return timeZone
  return DEFAULT_TIMEZONE
}

/** "24 Dec 2026" — DD MMM YYYY. Accepts ISO timestamps and date-only strings. */
export function formatDate(
  iso: string | null | undefined,
  timeZone: string = DEFAULT_TIMEZONE,
): string {
  if (!iso) return ''
  if (DATE_ONLY.test(iso)) {
    const [yearStr, monthStr, dayStr] = iso.split('-')
    const year = Number(yearStr)
    const month = Number(monthStr)
    const day = Number(dayStr)
    if (!year || !month || !day) return iso
    // dayStr is already zero-padded by the DATE_ONLY pattern, keeping DD MMM YYYY.
    return `${dayStr} ${MONTHS_SHORT[month - 1]} ${year}`
  }
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: resolveTimeZone(timeZone),
  }).format(date)
}

/** "24 Dec 2026, 15:00" — DD MMM YYYY HH:mm in the configured timezone. */
export function formatDateTime(
  iso: string | null | undefined,
  timeZone: string = DEFAULT_TIMEZONE,
): string {
  if (!iso) return ''
  if (DATE_ONLY.test(iso)) return formatDate(iso, timeZone)
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: resolveTimeZone(timeZone),
  }).format(date)
}

/** "Thu, 24 Dec 2026, 09:30" — weekday variant for fixtures. */
export function formatMatchStart(
  iso: string | null | undefined,
  timeZone: string = DEFAULT_TIMEZONE,
): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: resolveTimeZone(timeZone),
  }).format(date)
}

/** "24 Dec 2026" for a date range, or "Dates TBA" when incomplete. */
export function formatDateRange(
  start: string | null | undefined,
  end: string | null | undefined,
  timeZone: string = DEFAULT_TIMEZONE,
): string {
  if (!start || !end) return 'Dates TBA'
  return `${formatDate(start, timeZone)} – ${formatDate(end, timeZone)}`
}

const RELATIVE_UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ['second', 60],
  ['minute', 60],
  ['hour', 24],
  ['day', 7],
  ['week', 4.35],
  ['month', 12],
  ['year', Number.POSITIVE_INFINITY],
]

/** "5m ago", "in 2h" — compact relative time for notification lists. */
export function formatRelativeTime(
  iso: string | null | undefined,
  now: Date = new Date(),
): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  let deltaSeconds = (date.getTime() - now.getTime()) / 1000
  const formatter = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
  let unit: Intl.RelativeTimeFormatUnit = 'second'
  for (const [candidate, divisor] of RELATIVE_UNITS) {
    unit = candidate
    if (Math.abs(deltaSeconds) < divisor) break
    deltaSeconds /= divisor
  }
  return formatter.format(Math.round(deltaSeconds), unit)
}
