import { model, Schema, type Types } from 'mongoose';
import type { BookingStatus } from './booking.repository';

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

const bookingSchema = new Schema<BookingFields>({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  // Only the id is kept: the event may later be deleted, and the booking then shows event: null (D10).
  event: { type: Schema.Types.ObjectId, ref: 'Event', required: true },
  tickets: { type: Number, required: true },
  unitPriceInPaise: { type: Number, required: true },
  totalPriceInPaise: { type: Number, required: true },
  status: { type: String, required: true },
  bookedAt: { type: Date, required: true },
  cancelledAt: { type: Date, default: null },
});

export const BookingModel = model<BookingFields>('Booking', bookingSchema);
