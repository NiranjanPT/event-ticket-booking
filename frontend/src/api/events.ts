import { apiRequest } from './http'
import type { Event, EventChanges, EventFilters, NewEvent } from './types'

export function listEvents(): Promise<Event[]> {
  return apiRequest('/api/events')
}

export function searchEvents(filters: EventFilters): Promise<Event[]> {
  const query = new URLSearchParams(filters as Record<string, string>)
  return apiRequest(`/api/events/search?${query}`)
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
