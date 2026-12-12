// The API's data shapes, mirroring docs/SPEC.md sections 3 and 7. Money is integer paise and
// dates are ISO-8601 UTC strings, exactly as the API sends them.

export type Role = 'user' | 'admin'

export const CATEGORIES = ['concert', 'conference', 'sports', 'theatre'] as const
export type Category = (typeof CATEGORIES)[number]

export interface User {
  id: string
  name: string
  email: string
  role: Role
}

export interface Event {
  id: string
  code: string
  name: string
  venue: string
  category: Category
  startsAt: string
  priceInPaise: number
  seatsAvailable: number
  createdAt: string
  updatedAt: string
}

export interface EventSummary {
  id: string
  code: string
  name: string
  venue: string
  startsAt: string
}

export type BookingStatus = 'confirmed' | 'cancelled'

export interface Booking {
  id: string
  // null when the event was deleted after this booking was cancelled (D10)
  event: EventSummary | null
  tickets: number
  unitPriceInPaise: number
  totalPriceInPaise: number
  status: BookingStatus
  bookedAt: string
  cancelledAt: string | null
}

export interface RegisterRequest {
  name: string
  email: string
  password: string
}

export interface LoginRequest {
  email: string
  password: string
}

export interface LoginResponse {
  token: string
  user: User
}

export interface RegisterResponse {
  user: User
}

export interface NewEvent {
  code: string
  name: string
  venue: string
  category: Category
  startsAt: string
  priceInPaise: number
  seatsAvailable: number
}

// PUT /api/events/:id: any subset except seatsAvailable (D11)
export type EventChanges = Partial<Omit<NewEvent, 'seatsAvailable'>>

export interface EventFilters {
  name?: string
  venue?: string
  category?: Category
  from?: string
  to?: string
  minPrice?: number
  maxPrice?: number
}

export interface ErrorBody {
  error: {
    code: string
    message: string
    details?: Record<string, string>
  }
}
