import { apiRequest } from './http'
import type { Event, EventChanges, EventFilters, NewEvent } from './types'

export function listEvents(): Promise<Event[]> {
  return apiRequest('/api/events')
}

// Only filters that are set go into the query. Prices stay integer paise (D6); 0 is a real bound.
// URLSearchParams encodes "+" in an offset as %2B, which the API requires (SPEC 3.1).
function searchQuery(filters: EventFilters): URLSearchParams {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '') query.set(key, String(value))
  }
  return query
}

export function searchEvents(filters: EventFilters): Promise<Event[]> {
  return apiRequest(`/api/events/search?${searchQuery(filters)}`)
}

export function createEvent(event: NewEvent): Promise<Event> {
  return apiRequest('/api/events', { method: 'POST', body: event })
}

export function updateEvent(id: string, changes: EventChanges): Promise<Event> {
  return apiRequest(`/api/events/${encodeURIComponent(id)}`, { method: 'PUT', body: changes })
}

export function deleteEvent(id: string): Promise<void> {
  return apiRequest(`/api/events/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export function addSeats(id: string, seats: number): Promise<Event> {
  return apiRequest(`/api/events/${encodeURIComponent(id)}/add-seats`, { method: 'POST', body: { seats } })
}
