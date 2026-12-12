import { ApiError } from './api-error'

export const MAX_RETRIES = 2

// A network error (status 0, for example while Render wakes a sleeping instance) or a 5xx may pass
// on a second try. A 4xx is the API's considered answer, so asking again gives the same answer and
// only delays it (and a 401 must reach the login redirect at once).
// TanStack Query passes the number of failures so far, starting at 0.
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (failureCount >= MAX_RETRIES || !(error instanceof ApiError)) return false
  return error.status === 0 || error.status >= 500
}
