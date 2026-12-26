import { describe, expect, it } from 'vitest'

import {
  DATE_FORMAT_LABEL,
  DEFAULT_TIMEZONE,
  formatDate,
  formatDateRange,
  formatDateTime,
  formatMatchStart,
  formatRelativeTime,
  isValidTimeZone,
  resolveTimeZone,
} from './date'

// 2026-12-24T15:00:00Z is 20:30 the same day in Asia/Kolkata (UTC+5:30).
const UTC_AFTERNOON = '2026-12-24T15:00:00.000Z'

describe('formatDate', () => {
  it('formats an ISO timestamp as DD MMM YYYY in the given timezone', () => {
    expect(formatDate(UTC_AFTERNOON, 'Asia/Kolkata')).toBe('24 Dec 2026')
  })

  it('shifts the calendar day across a timezone boundary', () => {
    // 23:30Z is already 05:30 the next day in Kolkata.
    expect(formatDate('2026-12-24T23:30:00.000Z', 'Asia/Kolkata')).toBe(
      '25 Dec 2026',
    )
  })

  it('treats date-only strings as floating local dates', () => {
    expect(formatDate('2026-01-05', 'Asia/Kolkata')).toBe('05 Jan 2026')
  })

  it('defaults to the org timezone', () => {
    expect(formatDate(UTC_AFTERNOON)).toBe('24 Dec 2026')
  })

  it('returns an empty string for null/undefined and passes through garbage', () => {
    expect(formatDate(null)).toBe('')
    expect(formatDate(undefined)).toBe('')
    expect(formatDate('not a date')).toBe('not a date')
  })
})

describe('formatDateTime', () => {
  it('includes HH:mm in 24h time', () => {
    expect(formatDateTime(UTC_AFTERNOON, 'Asia/Kolkata')).toBe(
      '24 Dec 2026, 20:30',
    )
  })

  it('falls back to date-only formatting for date-only strings', () => {
    expect(formatDateTime('2026-01-05', 'Asia/Kolkata')).toBe('05 Jan 2026')
  })
})

describe('formatMatchStart', () => {
  it('renders a weekday-prefixed fixture time', () => {
    // 2026-12-24 is a Thursday.
    expect(formatMatchStart(UTC_AFTERNOON, 'Asia/Kolkata')).toBe(
      'Thu, 24 Dec 2026, 20:30',
    )
  })
})

describe('formatDateRange', () => {
  it('joins two dates with an en dash', () => {
    expect(formatDateRange('2026-01-05', '2026-01-20', 'Asia/Kolkata')).toBe(
      '05 Jan 2026 – 20 Jan 2026',
    )
  })

  it('reports TBA when either bound is missing', () => {
    expect(formatDateRange(null, '2026-01-20')).toBe('Dates TBA')
    expect(formatDateRange('2026-01-05', undefined)).toBe('Dates TBA')
  })
})

describe('formatRelativeTime', () => {
  const now = new Date('2026-12-26T12:00:00.000Z')

  it('formats a past timestamp', () => {
    expect(formatRelativeTime('2026-12-26T11:55:00.000Z', now)).toBe(
      '5 minutes ago',
    )
  })

  it('formats a future timestamp', () => {
    expect(formatRelativeTime('2026-12-26T14:00:00.000Z', now)).toBe(
      'in 2 hours',
    )
  })

  it('returns an empty string for missing input', () => {
    expect(formatRelativeTime(null, now)).toBe('')
    expect(formatRelativeTime(undefined, now)).toBe('')
  })
})

describe('timezone helpers', () => {
  it('validates known timezones', () => {
    expect(isValidTimeZone('Asia/Kolkata')).toBe(true)
    expect(isValidTimeZone('Not/AZone')).toBe(false)
  })

  it('resolves invalid timezones to the default', () => {
    expect(resolveTimeZone('Asia/Kolkata')).toBe('Asia/Kolkata')
    expect(resolveTimeZone('Not/AZone')).toBe(DEFAULT_TIMEZONE)
    expect(resolveTimeZone(undefined)).toBe(DEFAULT_TIMEZONE)
  })

  it('exposes the documented format label', () => {
    expect(DATE_FORMAT_LABEL).toBe('DD MMM YYYY')
    expect(DEFAULT_TIMEZONE).toBe('Asia/Kolkata')
  })
})
