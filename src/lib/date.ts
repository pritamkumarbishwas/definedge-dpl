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

// ---------------------------------------------------------------------------
// Timezone-aware wall-clock conversion (match date + startTime + timezone)
// ---------------------------------------------------------------------------

function zonedParts(
  instant: Date,
  timeZone: string,
  withSeconds: boolean,
): Record<string, string> {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: resolveTimeZone(timeZone),
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    ...(withSeconds ? { second: '2-digit' } : {}),
  }).formatToParts(instant)
  const out: Record<string, string> = {}
  for (const part of parts) out[part.type] = part.value
  return out
}

/**
 * Offset of `timeZone` from UTC at the given instant, in milliseconds
 * (positive = ahead of UTC, e.g. Asia/Kolkata is +19,800,000).
 */
export function timeZoneOffsetMs(instantIso: string, timeZone: string): number {
  const instant = new Date(instantIso)
  if (Number.isNaN(instant.getTime())) return 0
  const parts = zonedParts(instant, timeZone, true)
  const num = (type: string): number => Number(parts[type] ?? '0')
  const asUtc = Date.UTC(
    num('year'),
    num('month') - 1,
    num('day'),
    num('hour') % 24,
    num('minute'),
    num('second'),
  )
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000
}

/**
 * Convert a wall-clock date (YYYY-MM-DD) and time (HH:MM) in `timeZone` to the
 * matching ISO instant. A second correction pass keeps DST boundaries honest.
 */
export function zonedWallTimeToIso(
  date: string,
  startTime: string,
  timeZone: string,
): string {
  const wallUtc = Date.parse(`${date}T${startTime}:00Z`)
  if (Number.isNaN(wallUtc)) {
    throw new RangeError(`Invalid wall-clock time: ${date} ${startTime}`)
  }
  let guess = wallUtc
  for (let pass = 0; pass < 2; pass += 1) {
    const offset = timeZoneOffsetMs(new Date(guess).toISOString(), timeZone)
    const corrected = wallUtc - offset
    if (corrected === guess) break
    guess = corrected
  }
  return new Date(guess).toISOString()
}

/** Split an ISO instant into the wall-clock date/time parts for a timezone. */
export function isoToZonedWallTime(
  iso: string,
  timeZone: string,
): { date: string; startTime: string } {
  const instant = new Date(iso)
  if (Number.isNaN(instant.getTime())) return { date: '', startTime: '' }
  const parts = zonedParts(instant, timeZone, false)
  const hour = parts.hour === '24' ? '00' : (parts.hour ?? '00')
  return {
    date: `${parts.year ?? ''}-${parts.month ?? ''}-${parts.day ?? ''}`,
    startTime: `${hour}:${parts.minute ?? '00'}`,
  }
}

/** Today's date (YYYY-MM-DD) as seen from `timeZone`. */
export function todayInTimeZone(timeZone: string): string {
  return isoToZonedWallTime(new Date().toISOString(), timeZone).date
}
