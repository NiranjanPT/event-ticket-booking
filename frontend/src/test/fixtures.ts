import type { Booking, Event } from '../api/types'

export function anEvent(overrides: Partial<Event> = {}): Event {
  return {
    id: '665f1c2b9a1e4b0012345678',
    code: 'JAZZ-NIGHT',
    name: 'Monsoon Jazz Night',
    venue: 'Harbour Hall, Mumbai',
    category: 'concert',
    startsAt: '2026-12-24T14:00:00.000Z',
    priceInPaise: 149900,
    seatsAvailable: 120,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  }
}

export function aBooking(overrides: Partial<Booking> = {}): Booking {
  return {
    id: '665f1c2b9a1e4b0087654321',
    event: {
      id: '665f1c2b9a1e4b0012345678',
      code: 'JAZZ-NIGHT',
      name: 'Monsoon Jazz Night',
      venue: 'Harbour Hall, Mumbai',
      startsAt: '2026-12-24T14:00:00.000Z',
    },
    tickets: 2,
    unitPriceInPaise: 149900,
    totalPriceInPaise: 299800,
    status: 'confirmed',
    bookedAt: '2026-12-12T09:00:00.000Z',
    cancelledAt: null,
    ...overrides,
  }
}
