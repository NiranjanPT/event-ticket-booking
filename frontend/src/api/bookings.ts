import { apiRequest } from './http'
import type { Booking } from './types'

export function bookTickets(eventId: string, tickets: number): Promise<Booking> {
  return apiRequest(`/api/events/${encodeURIComponent(eventId)}/book`, { method: 'POST', body: { tickets } })
}

export function listMyBookings(): Promise<Booking[]> {
  return apiRequest('/api/bookings/me')
}

export function cancelBooking(id: string): Promise<Booking> {
  return apiRequest(`/api/bookings/${encodeURIComponent(id)}/cancel`, { method: 'POST' })
}
