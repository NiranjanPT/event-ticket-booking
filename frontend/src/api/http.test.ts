import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { sessionStore } from '../features/auth/session-store'
import { aSession } from '../test/fixtures'
import { server } from '../test/msw-server'
import { ApiError } from './api-error'
import { apiRequest } from './http'

const API = 'http://api.test'

interface Seen {
  method: string
  url: string
  contentType: string | null
  authorization: string | null
  body: unknown
}

// Records what reached the API and answers with the given response.
function recordRequests(answer: () => Response = () => HttpResponse.json({ ok: true })): Seen[] {
  const seen: Seen[] = []
  server.use(
    http.all(`${API}/*`, async ({ request }) => {
      const text = await request.text()
      seen.push({
        method: request.method,
        url: request.url,
        contentType: request.headers.get('Content-Type'),
        authorization: request.headers.get('Authorization'),
        body: text ? JSON.parse(text) : undefined,
      })
      return answer()
    }),
  )
  return seen
}

describe('apiRequest', () => {
  describe('the request it sends', () => {
    it('GETs the path under VITE_API_URL by default', async () => {
      const seen = recordRequests()

      await apiRequest('/api/events')

      expect(seen).toHaveLength(1)
      expect(seen[0].method).toBe('GET')
      expect(seen[0].url).toBe(`${API}/api/events`)
      expect(seen[0].body).toBeUndefined()
    })

    it('sends the body as JSON with the given method', async () => {
      const seen = recordRequests()

      await apiRequest('/api/events/abc/book', { method: 'POST', body: { tickets: 2 } })

      expect(seen[0].method).toBe('POST')
      expect(seen[0].contentType).toBe('application/json')
      expect(seen[0].body).toEqual({ tickets: 2 })
    })

    it('sends the session token as a Bearer token', async () => {
      const session = aSession()
      sessionStore.save(session)
      const seen = recordRequests()

      await apiRequest('/api/bookings/me')

      expect(seen[0].authorization).toBe(`Bearer ${session.token}`)
    })

    it('sends no Authorization header when logged out', async () => {
      const seen = recordRequests()

      await apiRequest('/api/events')

      expect(seen[0].authorization).toBeNull()
    })

    it('sends no Authorization header with auth: false, even when signed in', async () => {
      sessionStore.save(aSession())
      const seen = recordRequests()

      await apiRequest('/api/auth/login', { method: 'POST', body: { email: 'a@b.c', password: 'x' }, auth: false })

      expect(seen[0].authorization).toBeNull()
    })
  })

  describe('a successful response', () => {
    it('resolves with the parsed JSON body', async () => {
      recordRequests(() => HttpResponse.json([{ id: 'e1' }], { status: 200 }))

      await expect(apiRequest('/api/events')).resolves.toEqual([{ id: 'e1' }])
    })

    it('resolves with undefined for 204 No Content', async () => {
      recordRequests(() => new HttpResponse(null, { status: 204 }))

      await expect(apiRequest('/api/events/abc', { method: 'DELETE' })).resolves.toBeUndefined()
    })
  })
})

describe('apiRequest failures', () => {
  async function failureOf(promise: Promise<unknown>): Promise<ApiError> {
    const error = await promise.then(
      () => {
        throw new Error('expected the request to fail')
      },
      (reason: unknown) => reason,
    )
    expect(error).toBeInstanceOf(ApiError)
    return error as ApiError
  }

  it('turns the API error envelope into an ApiError with status, code and message', async () => {
    recordRequests(() =>
      HttpResponse.json({ error: { code: 'NOT_ENOUGH_SEATS', message: 'Not enough seats available' } }, { status: 409 }),
    )

    const error = await failureOf(apiRequest('/api/events/abc/book', { method: 'POST', body: { tickets: 9 } }))

    expect(error).toMatchObject({ status: 409, code: 'NOT_ENOUGH_SEATS', message: 'Not enough seats available' })
    expect(error.details).toBeUndefined()
  })

  it('keeps the per-field details of a validation error', async () => {
    recordRequests(() =>
      HttpResponse.json(
        {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Request validation failed',
            details: { email: 'must be a valid email', password: 'must be at least 8 characters' },
          },
        },
        { status: 400 },
      ),
    )

    const error = await failureOf(apiRequest('/api/auth/register', { method: 'POST', body: {}, auth: false }))

    expect(error).toMatchObject({ status: 400, code: 'VALIDATION_ERROR' })
    expect(error.details).toEqual({ email: 'must be a valid email', password: 'must be at least 8 characters' })
  })

  it.each([
    { label: 'an HTML error page', response: () => new HttpResponse('<h1>Bad Gateway</h1>', { status: 502, headers: { 'Content-Type': 'text/html' } }), status: 502 },
    { label: 'JSON without the error envelope', response: () => HttpResponse.json({ message: 'oops' }, { status: 500 }), status: 500 },
  ])('answers $label with a generic UNEXPECTED_RESPONSE error', async ({ response, status }) => {
    recordRequests(response)

    const error = await failureOf(apiRequest('/api/events'))

    expect(error).toMatchObject({ status, code: 'UNEXPECTED_RESPONSE', message: 'Something went wrong. Please try again.' })
  })

  it('turns a network failure into NETWORK_ERROR with status 0', async () => {
    recordRequests(() => HttpResponse.error())

    const error = await failureOf(apiRequest('/api/events'))

    expect(error).toMatchObject({ status: 0, code: 'NETWORK_ERROR', message: 'Could not reach the server. Please try again.' })
  })
})
