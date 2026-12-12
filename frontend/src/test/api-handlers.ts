import { http, HttpResponse, type JsonBodyType } from 'msw'
import { server } from './msw-server'
import { API } from './record-requests'

type Method = 'get' | 'post' | 'put' | 'delete'

// Answers one endpoint with a JSON body (or 204 when body is null). Returns the recorded calls.
export function stubEndpoint(method: Method, path: string, body: JsonBodyType, status = 200) {
  const calls: { url: URL; body: unknown }[] = []
  server.use(
    http[method](`${API}${path}`, async ({ request }) => {
      const text = await request.text()
      calls.push({ url: new URL(request.url), body: text ? JSON.parse(text) : undefined })
      return body === null ? new HttpResponse(null, { status }) : HttpResponse.json(body, { status })
    }),
  )
  return calls
}

export function errorBody(code: string, message: string, details?: Record<string, string>) {
  return { error: { code, message, ...(details ? { details } : {}) } }
}

// For tests about routing and auth: the pages they land on load nothing.
export function stubEmptyPages() {
  stubEndpoint('get', '/api/events', [])
  stubEndpoint('get', '/api/bookings/me', [])
}
