import { describe, expect, it } from 'vitest'
import { formatDateTime } from './date-time'

describe('formatDateTime', () => {
  it.each([
    { iso: '2026-12-24T14:30:00.000Z', timeZone: 'Asia/Kolkata', expected: 'Thu, 24 Dec 2026, 8:00 pm' },
    { iso: '2026-12-24T14:30:00.000Z', timeZone: 'UTC', expected: 'Thu, 24 Dec 2026, 2:30 pm' },
    { iso: '2026-12-24T21:00:00.000Z', timeZone: 'Asia/Kolkata', expected: 'Fri, 25 Dec 2026, 2:30 am' },
    { iso: '2027-01-05T00:05:00.000Z', timeZone: 'UTC', expected: 'Tue, 5 Jan 2027, 12:05 am' },
  ])('formats $iso in $timeZone as "$expected"', ({ iso, timeZone, expected }) => {
    expect(formatDateTime(iso, timeZone)).toBe(expected)
  })
})
