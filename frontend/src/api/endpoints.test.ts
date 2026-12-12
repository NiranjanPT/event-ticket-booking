import { HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { sessionStore } from '../features/auth/session-store'
import { aSession, anEvent } from '../test/fixtures'
import { recordRequests } from '../test/record-requests'
import { login, register } from './auth'
import { bookTickets, cancelBooking, listMyBookings } from './bookings'
import { addSeats, createEvent, deleteEvent, listEvents, searchEvents, updateEvent } from './events'

const session = aSession()
const BEARER = `Bearer ${session.token}`
const EVENT_ID = '665f1c2b9a1e4b0012345678'
const BOOKING_ID = '665f1c2b9a1e4b0087654321'
const { code, name, venue, category, startsAt, priceInPaise, seatsAvailable } = anEvent()
const newEvent = { code, name, venue, category, startsAt, priceInPaise, seatsAvailable }

beforeEach(() => {
  sessionStore.save(session)
})

describe('API endpoint functions', () => {
  it.each([
    {
      endpoint: 'register',
      call: () => register({ name: 'Asha Rao', email: 'asha@example.com', password: 'secret-pass' }),
      method: 'POST',
      path: '/api/auth/register',
      body: { name: 'Asha Rao', email: 'asha@example.com', password: 'secret-pass' },
      authorization: null,
    },
    {
      endpoint: 'login',
      call: () => login({ email: 'asha@example.com', password: 'secret-pass' }),
      method: 'POST',
      path: '/api/auth/login',
      body: { email: 'asha@example.com', password: 'secret-pass' },
      authorization: null,
    },
    { endpoint: 'listEvents', call: () => listEvents(), method: 'GET', path: '/api/events', body: undefined, authorization: BEARER },
    {
      endpoint: 'searchEvents',
      call: () => searchEvents({ name: 'jazz' }),
      method: 'GET',
      path: '/api/events/search?name=jazz',
      body: undefined,
      authorization: BEARER,
    },
    { endpoint: 'createEvent', call: () => createEvent(newEvent), method: 'POST', path: '/api/events', body: newEvent, authorization: BEARER },
    {
      endpoint: 'updateEvent',
      call: () => updateEvent(EVENT_ID, { name: 'Renamed' }),
      method: 'PUT',
      path: `/api/events/${EVENT_ID}`,
      body: { name: 'Renamed' },
      authorization: BEARER,
    },
    {
      endpoint: 'addSeats',
      call: () => addSeats(EVENT_ID, 25),
      method: 'POST',
      path: `/api/events/${EVENT_ID}/add-seats`,
      body: { seats: 25 },
      authorization: BEARER,
    },
    {
      endpoint: 'bookTickets',
      call: () => bookTickets(EVENT_ID, 2),
      method: 'POST',
      path: `/api/events/${EVENT_ID}/book`,
      body: { tickets: 2 },
      authorization: BEARER,
    },
    { endpoint: 'listMyBookings', call: () => listMyBookings(), method: 'GET', path: '/api/bookings/me', body: undefined, authorization: BEARER },
    {
      endpoint: 'cancelBooking',
      call: () => cancelBooking(BOOKING_ID),
      method: 'POST',
      path: `/api/bookings/${BOOKING_ID}/cancel`,
      body: undefined,
      authorization: BEARER,
    },
  ])('$endpoint sends $method $path and resolves with the response body', async ({ call, method, path, body, authorization }) => {
    const seen = recordRequests(() => HttpResponse.json({ answer: 42 }))

    await expect(call()).resolves.toEqual({ answer: 42 })

    expect(seen).toHaveLength(1)
    expect(seen[0]).toMatchObject({ method, path, body, authorization })
  })

  it('deleteEvent sends DELETE /api/events/:id and resolves with nothing (204)', async () => {
    const seen = recordRequests(() => new HttpResponse(null, { status: 204 }))

    await expect(deleteEvent(EVENT_ID)).resolves.toBeUndefined()

    expect(seen[0]).toMatchObject({ method: 'DELETE', path: `/api/events/${EVENT_ID}`, authorization: BEARER })
  })
})

describe('searchEvents query string', () => {
  async function querySentFor(filters: Parameters<typeof searchEvents>[0]): Promise<Record<string, string>> {
    const seen = recordRequests(() => HttpResponse.json([]))
    await searchEvents(filters)
    return Object.fromEntries(new URL(seen[0].url).searchParams)
  }

  it('sends every filter that is set, with prices as paise digits and 0 kept as a real bound', async () => {
    const query = await querySentFor({
      name: 'jazz',
      venue: 'Mumbai',
      category: 'concert',
      from: '2026-12-24T00:00:00.000+05:30',
      to: '2026-12-31T23:59:59.000Z',
      minPrice: 0,
      maxPrice: 149900,
    })

    expect(query).toEqual({
      name: 'jazz',
      venue: 'Mumbai',
      category: 'concert',
      from: '2026-12-24T00:00:00.000+05:30',
      to: '2026-12-31T23:59:59.000Z',
      minPrice: '0',
      maxPrice: '149900',
    })
  })

  it('leaves out filters that are undefined or empty', async () => {
    const query = await querySentFor({ name: '', venue: undefined, category: 'sports', maxPrice: undefined })

    expect(query).toEqual({ category: 'sports' })
  })
})
