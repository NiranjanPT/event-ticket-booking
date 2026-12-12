import { type HydratedDocument, isObjectIdOrHexString, Types } from 'mongoose';
import { sessionOf } from '../../shared/mongo-unit-of-work';
import type { Transaction } from '../../shared/unit-of-work';
import type { ConfirmedBookingCheck } from '../events/confirmed-booking-check';
import type { EventFields } from '../events/event.model';
import { toEvent } from '../events/mongo-event.repository';
import { type BookingFields, BookingModel } from './booking.model';
import type {
  Booking,
  BookingRecord,
  BookingRepository,
  EventSummary,
  NewBooking,
} from './booking.repository';
import { toEventSummary } from './event-summary';

// The stored fields a Booking shows, whether the event was populated or not.
type StoredBooking = Omit<BookingFields, 'user' | 'event'> & { _id: Types.ObjectId };

function toBooking(doc: StoredBooking, event: EventSummary | null): Booking {
  return {
    id: doc._id.toString(),
    event,
    tickets: doc.tickets,
    unitPriceInPaise: doc.unitPriceInPaise,
    totalPriceInPaise: doc.totalPriceInPaise,
    status: doc.status,
    bookedAt: doc.bookedAt,
    cancelledAt: doc.cancelledAt,
  };
}

function toRecord(doc: HydratedDocument<BookingFields>): BookingRecord {
  return {
    id: doc._id.toString(),
    eventId: doc.event.toString(),
    tickets: doc.tickets,
    unitPriceInPaise: doc.unitPriceInPaise,
    totalPriceInPaise: doc.totalPriceInPaise,
    status: doc.status,
    bookedAt: doc.bookedAt,
    cancelledAt: doc.cancelledAt,
  };
}

export class MongoBookingRepository implements BookingRepository, ConfirmedBookingCheck {
  async create(booking: NewBooking, tx?: Transaction): Promise<Booking> {
    // The array form is the one that accepts a session.
    const [doc] = await BookingModel.create(
      [
        {
          user: new Types.ObjectId(booking.userId),
          event: new Types.ObjectId(booking.event.id),
          tickets: booking.tickets,
          unitPriceInPaise: booking.unitPriceInPaise,
          totalPriceInPaise: booking.totalPriceInPaise,
          status: booking.status,
          bookedAt: booking.bookedAt,
        },
      ],
      { session: sessionOf(tx) },
    );
    // The caller already holds the event, so its summary is reused instead of read back.
    return toBooking(doc, booking.event);
  }

  async findByUser(userId: string): Promise<Booking[]> {
    // The { user: 1 } index serves the filter.
    const docs = await BookingModel.find({ user: userId })
      // _id breaks ties, so bookings made at the same instant always come back in one order (A-29).
      .sort({ bookedAt: -1, _id: -1 })
      // Mongoose sets event to null when the referenced event no longer exists.
      .populate<{ event: HydratedDocument<EventFields> | null }>('event');
    // A booking outlives a deleted event and then shows event: null (D10).
    return docs.map((doc) => toBooking(doc, doc.event && toEventSummary(toEvent(doc.event))));
  }

  async cancel(
    id: string,
    userId: string,
    at: Date,
    tx?: Transaction,
  ): Promise<BookingRecord | null> {
    // A malformed id can match no booking (A-22).
    if (!isObjectIdOrHexString(id)) return null;
    // Owner, status and the change are one operation on one document: of two cancels at once,
    // only the first still finds the booking confirmed (D3, A-11).
    const doc = await BookingModel.findOneAndUpdate(
      { _id: id, user: userId, status: 'confirmed' },
      { status: 'cancelled', cancelledAt: at },
      { returnDocument: 'after', session: sessionOf(tx) },
    );
    return doc ? toRecord(doc) : null;
  }

  async findOwned(id: string, userId: string): Promise<BookingRecord | null> {
    if (!isObjectIdOrHexString(id)) return null;
    const doc = await BookingModel.findOne({ _id: id, user: userId });
    return doc ? toRecord(doc) : null;
  }

  async hasConfirmedBookings(eventId: string, tx: Transaction): Promise<boolean> {
    if (!isObjectIdOrHexString(eventId)) return false;
    const found = await BookingModel.exists({ event: eventId, status: 'confirmed' }).setOptions({
      session: sessionOf(tx),
    });
    return found !== null;
  }
}
