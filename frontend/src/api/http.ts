import { toast } from 'sonner'
import { sessionStore } from '../features/auth/session-store'
import { ApiError, NETWORK_ERROR, UNEXPECTED_RESPONSE } from './api-error'
import type { ErrorBody } from './types'

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  body?: unknown
  // false for login and register: they must not send a token.
  auth?: boolean
}

function isErrorBody(value: unknown): value is ErrorBody {
  if (typeof value !== 'object' || value === null || !('error' in value)) return false
  const error: unknown = value.error
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string' &&
    'message' in error &&
    typeof error.message === 'string'
  )
}

// A proxy or platform error page (Render's 502, for example) has no error envelope.
async function errorFrom(response: Response): Promise<ApiError> {
  const body: unknown = await response.json().catch(() => null)
  if (isErrorBody(body)) {
    return new ApiError(response.status, body.error.code, body.error.message, body.error.details)
  }
  return new ApiError(response.status, UNEXPECTED_RESPONSE, 'Something went wrong. Please try again.')
}

async function send(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init)
  } catch {
    throw new ApiError(0, NETWORK_ERROR, 'Could not reach the server. Please try again.')
  }
}

export async function apiRequest<T>(path: string, { method = 'GET', body, auth = true }: RequestOptions = {}): Promise<T> {
  const headers = new Headers()
  if (body !== undefined) headers.set('Content-Type', 'application/json')
  const token = auth ? sessionStore.get()?.token : undefined
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const response = await send(`${import.meta.env.VITE_API_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })

  // A token the API refuses has expired or is otherwise unusable (A-19: no refresh token). Ending the
  // session makes every route guard send the user to /login. Login itself sends no token, so a wrong
  // password stays a form error.
  if (response.status === 401 && token) {
    sessionStore.clear()
    toast.error('Your session has expired. Please log in again.')
  }
  if (!response.ok) throw await errorFrom(response)
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}
