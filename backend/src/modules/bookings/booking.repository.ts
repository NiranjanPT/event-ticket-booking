import type { Transaction } from '../../shared/unit-of-work';

export const BOOKING_STATUSES = ['confirmed', 'cancelled'] as const;

export type BookingStatus = (typeof BOOKING_STATUSES)[number];

// What a booking shows of its event (SPEC 3.2).
export interface EventSummary {
  id: string;
  code: string;
  name: string;
  venue: string;
  startsAt: Date;
}

// The booking as the API returns it. The owner is not part of it: callers only ever see their own.
export interface Booking {
  id: string;
  // null once the event has been deleted (D10).
  event: EventSummary | null;
  tickets: number;
  // The event price when the booking was made; later price changes don't touch it (A-6).
  unitPriceInPaise: number;
  totalPriceInPaise: number;
  status: BookingStatus;
  bookedAt: Date;
  cancelledAt: Date | null;
}

export interface NewBooking {
  userId: string;
  event: EventSummary;
  tickets: number;
  unitPriceInPaise: number;
  totalPriceInPaise: number;
  status: 'confirmed';
  bookedAt: Date;
}

// The service depends on this interface only; the Mongoose implementation is wired in container.ts (D4).
export interface BookingRepository {
  create(booking: NewBooking, tx?: Transaction): Promise<Booking>;
  // The user's bookings, newest bookedAt first (SPEC endpoint 10).
  findByUser(userId: string): Promise<Booking[]>;
}
