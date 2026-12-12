import { model, Schema, type Types } from 'mongoose';
import { BOOKING_STATUSES, type BookingStatus } from './booking.repository';

export interface BookingFields {
  user: Types.ObjectId;
  event: Types.ObjectId;
  tickets: number;
  unitPriceInPaise: number;
  totalPriceInPaise: number;
  status: BookingStatus;
  bookedAt: Date;
  cancelledAt: Date | null;
}

// An integer of at least min, so a write that bypasses the service (seed, factories) can't store
// a fractional or negative amount either.
const integerFrom = (min: number) => ({
  type: Number,
  required: true,
  min,
  validate: { validator: Number.isInteger, message: '{PATH} must be an integer' },
});

const bookingSchema = new Schema<BookingFields>({
  // Indexed because a user's bookings are looked up by user (SPEC section 4).
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  // Only the id is kept: the event may later be deleted, and the booking then shows event: null (D10).
  event: { type: Schema.Types.ObjectId, ref: 'Event', required: true },
  tickets: integerFrom(1),
  unitPriceInPaise: integerFrom(0),
  totalPriceInPaise: integerFrom(0),
  status: { type: String, required: true, enum: BOOKING_STATUSES },
  bookedAt: { type: Date, required: true },
  cancelledAt: { type: Date, default: null },
});

// Deleting an event checks for its confirmed bookings inside a transaction (A-13); this index
// keeps that check from reading every booking.
bookingSchema.index({ event: 1, status: 1 });

export const BookingModel = model<BookingFields>('Booking', bookingSchema);
