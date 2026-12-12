import type { Booking, Event, User } from '../api/types'
import type { Session } from '../features/auth/session-store'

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

function base64Url(text: string): string {
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

// A JWT-shaped string with the given payload. The signature is fake: the client never verifies
// it, only reads `exp` (the API verifies every request).
export function aTokenWithPayload(payload: object): string {
  return [base64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' })), base64Url(JSON.stringify(payload)), 'fake-signature'].join('.')
}

// A token that expires at the given instant (an hour from the real clock by default).
export function aToken({ expiresAt = new Date(Date.now() + 60 * 60 * 1000) }: { expiresAt?: Date } = {}): string {
  return aTokenWithPayload({ sub: '665f1c2b9a1e4b00aaaaaaaa', role: 'user', exp: Math.floor(expiresAt.getTime() / 1000) })
}

export function aUser(overrides: Partial<User> = {}): User {
  return { id: '665f1c2b9a1e4b00aaaaaaaa', name: 'Asha Rao', email: 'asha@example.com', role: 'user', ...overrides }
}

export function anAdmin(overrides: Partial<User> = {}): User {
  return aUser({ id: '665f1c2b9a1e4b00bbbbbbbb', name: 'Dev Admin', email: 'admin@example.com', role: 'admin', ...overrides })
}

export function aSession({ user = aUser(), token = aToken() }: { user?: User; token?: string } = {}): Session {
  return { token, user }
}
