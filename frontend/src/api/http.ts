import { sessionStore } from '../features/auth/session-store'

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  body?: unknown
  // false for login and register: they must not send a token.
  auth?: boolean
}

export async function apiRequest<T>(path: string, { method = 'GET', body, auth = true }: RequestOptions = {}): Promise<T> {
  const headers = new Headers()
  if (body !== undefined) headers.set('Content-Type', 'application/json')
  const token = auth ? sessionStore.get()?.token : undefined
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const response = await fetch(`${import.meta.env.VITE_API_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })

  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}
