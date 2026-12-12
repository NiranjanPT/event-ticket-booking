import { describe, expect, it } from 'vitest'
import { anEvent } from '../test/fixtures'
import { canBook } from './booking-rules'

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
