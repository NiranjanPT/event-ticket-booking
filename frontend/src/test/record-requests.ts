import { http, HttpResponse } from 'msw'
import { server } from './msw-server'

export const API = 'http://api.test'

export interface SeenRequest {
  method: string
  url: string
  // pathname plus query string, e.g. /api/events/search?name=jazz
  path: string
  contentType: string | null
  authorization: string | null
  body: unknown
}

// Records every request that reaches the test API and answers each with `answer()`.
export function recordRequests(answer: () => Response = () => HttpResponse.json({ ok: true })): SeenRequest[] {
  const seen: SeenRequest[] = []
  server.use(
    http.all(`${API}/*`, async ({ request }) => {
      const text = await request.text()
      const url = new URL(request.url)
      seen.push({
        method: request.method,
        url: request.url,
        path: `${url.pathname}${url.search}`,
        contentType: request.headers.get('Content-Type'),
        authorization: request.headers.get('Authorization'),
        body: text ? JSON.parse(text) : undefined,
      })
      return answer()
    }),
  )
  return seen
}
