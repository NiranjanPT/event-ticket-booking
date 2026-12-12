import { ApiError } from '../../api/api-error'

export type FieldErrors = Record<string, string>

// The API is the only validator (forms use noValidate): its `details` name the failing fields.
export function fieldErrorsOf(error: unknown): FieldErrors {
  return error instanceof ApiError && error.details ? error.details : {}
}

// Anything that is not about one field (wrong credentials, a taken email, no network) is shown
// once for the whole form. Field errors are shown next to their fields instead.
export function formErrorOf(error: unknown): string | null {
  if (error === null || error === undefined) return null
  if (error instanceof ApiError) return error.details ? null : error.message
  return 'Something went wrong. Please try again.'
}
