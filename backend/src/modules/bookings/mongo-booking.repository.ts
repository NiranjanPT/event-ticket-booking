import { Types } from 'mongoose';
import { sessionOf } from '../../shared/mongo-unit-of-work';
import type { Transaction } from '../../shared/unit-of-work';
import { BookingModel } from './booking.model';
import type { Booking, BookingRepository, NewBooking } from './booking.repository';

export class MongoBookingRepository implements BookingRepository {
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
    return {
      id: doc._id.toString(),
      event: booking.event,
      tickets: doc.tickets,
      unitPriceInPaise: doc.unitPriceInPaise,
      totalPriceInPaise: doc.totalPriceInPaise,
      status: doc.status,
      bookedAt: doc.bookedAt,
      cancelledAt: doc.cancelledAt,
    };
  }
}
