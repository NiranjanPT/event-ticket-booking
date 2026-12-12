import { describe, expect, it } from 'vitest'
import { ApiError } from './api-error'
import { MAX_RETRIES, shouldRetry } from './retry-policy'

const networkError = new ApiError(0, 'NETWORK_ERROR', 'Could not reach the server. Please try again.')
const serverError = (status: number) => new ApiError(status, 'INTERNAL_ERROR', 'Something went wrong')
const clientError = (status: number, code: string) => new ApiError(status, code, 'refused')

// TanStack Query passes the number of failures so far: 0 after the first failed attempt.
describe('shouldRetry', () => {
  it('allows at most 2 retries', () => {
    expect(MAX_RETRIES).toBe(2)
  })

  it.each([
    { label: 'a network error', error: networkError },
    { label: 'a 500', error: serverError(500) },
    { label: 'a 502', error: serverError(502) },
    { label: 'a 503', error: serverError(503) },
  ])('retries $label after the 1st and 2nd failure, then stops', ({ error }) => {
    expect([0, 1, 2, 3].map((failureCount) => shouldRetry(failureCount, error))).toEqual([true, true, false, false])
  })

  it.each([
    { status: 400, code: 'VALIDATION_ERROR' },
    { status: 401, code: 'UNAUTHORIZED' },
    { status: 403, code: 'FORBIDDEN' },
    { status: 404, code: 'EVENT_NOT_FOUND' },
    { status: 409, code: 'NOT_ENOUGH_SEATS' },
    { status: 413, code: 'PAYLOAD_TOO_LARGE' },
  ])('never retries a $status $code: asking again gives the same answer', ({ status, code }) => {
    expect(shouldRetry(0, clientError(status, code))).toBe(false)
  })

  it('does not retry an error that did not come from the API client', () => {
    expect(shouldRetry(0, new TypeError('x is undefined'))).toBe(false)
  })
})
