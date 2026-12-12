import { HttpResponse } from 'msw'
import { toast } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { sessionStore } from '../features/auth/session-store'
import { aSession } from '../test/fixtures'
import { API, recordRequests } from '../test/record-requests'
import { ApiError } from './api-error'
import { apiRequest } from './http'

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))

afterEach(() => {
  vi.clearAllMocks()
})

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

describe('apiRequest on 401', () => {
  const unauthorized = () =>
    HttpResponse.json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }, { status: 401 })

  it('ends the session and says why when a request that carried a token gets 401', async () => {
    sessionStore.save(aSession())
    recordRequests(unauthorized)

    await expect(apiRequest('/api/bookings/me')).rejects.toMatchObject({ status: 401, code: 'UNAUTHORIZED' })

    expect(sessionStore.get()).toBeNull()
    expect(toast.error).toHaveBeenCalledWith('Your session has expired. Please log in again.')
  })

  it('keeps the session when a request sent without a token (auth: false) gets 401', async () => {
    const session = aSession()
    sessionStore.save(session)
    recordRequests(() =>
      HttpResponse.json({ error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' } }, { status: 401 }),
    )

    await expect(
      apiRequest('/api/auth/login', { method: 'POST', body: { email: 'a@b.c', password: 'wrong' }, auth: false }),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' })

    expect(sessionStore.get()).toEqual(session)
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('shows no expiry message when there was no session', async () => {
    recordRequests(unauthorized)

    await expect(apiRequest('/api/events')).rejects.toMatchObject({ status: 401 })

    expect(toast.error).not.toHaveBeenCalled()
  })

  it('keeps the session on 403, which is about the role, not the token', async () => {
    const session = aSession()
    sessionStore.save(session)
    recordRequests(() => HttpResponse.json({ error: { code: 'FORBIDDEN', message: 'Admin access required' } }, { status: 403 }))

    await expect(apiRequest('/api/events', { method: 'POST', body: {} })).rejects.toMatchObject({ status: 403 })

    expect(sessionStore.get()).toEqual(session)
  })
})

describe('apiRequest on a hung server', () => {
  // A fetch that never answers, and rejects the way fetch does once its signal aborts.
  function stubHangingFetch() {
    const calls: RequestInit[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation((_input, init = {}) => {
      calls.push(init)
      return new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => reject(new DOMException('The operation was aborted.', 'AbortError')))
        if (!init.signal) reject(new TypeError('no signal to abort with'))
      })
    })
    return calls
  }

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('aborts the request after 60 seconds, not before', async () => {
    vi.useFakeTimers()
    const calls = stubHangingFetch()

    const pending = apiRequest('/api/events').catch(() => undefined)
    await vi.advanceTimersByTimeAsync(59_999)
    expect(calls[0].signal?.aborted).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(calls[0].signal?.aborted).toBe(true)
    await pending
  })

  it('rejects with TIMEOUT and a message for people', async () => {
    vi.useFakeTimers()
    stubHangingFetch()

    const result = apiRequest('/api/events').catch((error: unknown) => error)
    await vi.advanceTimersByTimeAsync(60_000)

    const error = await result
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 0, code: 'TIMEOUT', message: 'The server took too long to respond. Please try again.' })
  })
})
