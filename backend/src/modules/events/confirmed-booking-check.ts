import type { Transaction } from '../../shared/unit-of-work';

// What deleting an event needs to know about bookings (A-13). The events module owns this port,
// and the bookings module implements it, so events never depends on bookings (D4).
export interface ConfirmedBookingCheck {
  // The transaction is required: the answer is only safe to act on inside the same transaction
  // as the delete, where a booking committing in between makes the delete conflict and rerun.
  hasConfirmedBookings(eventId: string, tx: Transaction): Promise<boolean>;
}
