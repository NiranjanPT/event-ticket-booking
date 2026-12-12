import { describe, expect, it } from 'vitest'
import type { BookingStatus, EventSummary } from '../api/types'
import { aBooking, anEvent } from '../test/fixtures'
import { canBook, canCancel } from './booking-rules'

const NOW = new Date('2026-12-20T12:00:00.000Z')
const ONE_HOUR_LATER = '2026-12-20T13:00:00.000Z'
const ONE_HOUR_EARLIER = '2026-12-20T11:00:00.000Z'
const EXACTLY_NOW = '2026-12-20T12:00:00.000Z'

describe('canBook', () => {
  it.each([
    { label: 'an upcoming event with seats', startsAt: ONE_HOUR_LATER, seatsAvailable: 5, expected: { ok: true } },
    { label: 'an upcoming sold-out event', startsAt: ONE_HOUR_LATER, seatsAvailable: 0, expected: { ok: false, reason: 'Sold out' } },
    { label: 'an event that started an hour ago', startsAt: ONE_HOUR_EARLIER, seatsAvailable: 5, expected: { ok: false, reason: 'Started' } },
    { label: 'an event that starts exactly now', startsAt: EXACTLY_NOW, seatsAvailable: 5, expected: { ok: false, reason: 'Started' } },
    { label: 'a started, sold-out event (started wins, A-23)', startsAt: ONE_HOUR_EARLIER, seatsAvailable: 0, expected: { ok: false, reason: 'Started' } },
  ])('$label → $expected', ({ startsAt, seatsAvailable, expected }) => {
    expect(canBook(anEvent({ startsAt, seatsAvailable }), NOW)).toEqual(expected)
  })
})

describe('canCancel', () => {
  const eventStarting = (startsAt: string): EventSummary => ({
    id: '665f1c2b9a1e4b0012345678',
    code: 'JAZZ-NIGHT',
    name: 'Monsoon Jazz Night',
    venue: 'Harbour Hall, Mumbai',
    startsAt,
  })

  it.each<{ label: string; status: BookingStatus; event: EventSummary | null; expected: object }>([
    { label: 'a confirmed booking for an upcoming event', status: 'confirmed', event: eventStarting(ONE_HOUR_LATER), expected: { ok: true } },
    { label: 'a cancelled booking', status: 'cancelled', event: eventStarting(ONE_HOUR_LATER), expected: { ok: false, reason: 'Cancelled' } },
    { label: 'a confirmed booking whose event started', status: 'confirmed', event: eventStarting(ONE_HOUR_EARLIER), expected: { ok: false, reason: 'Event started' } },
    { label: 'a confirmed booking whose event starts exactly now', status: 'confirmed', event: eventStarting(EXACTLY_NOW), expected: { ok: false, reason: 'Event started' } },
    { label: 'a confirmed booking whose event was removed', status: 'confirmed', event: null, expected: { ok: false, reason: 'Event removed' } },
    { label: 'a cancelled booking whose event was removed', status: 'cancelled', event: null, expected: { ok: false, reason: 'Cancelled' } },
  ])('$label → $expected', ({ status, event, expected }) => {
    expect(canCancel(aBooking({ status, event }), NOW)).toEqual(expected)
  })
})
