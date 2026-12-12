import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { BookingModel } from '../../src/modules/bookings/booking.model';
import type { BookingStatus } from '../../src/modules/bookings/booking.repository';
import { type CreateBookingOptions, createBooking } from '../helpers/factories';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/test-db';

// The service validates first; these rules protect writes that bypass it, such as the seed script
// and the test factories (defence in depth, as for events in D27).

beforeAll(connectTestDb);
afterEach(clearTestDb);
afterAll(closeTestDb);

function storedBookingCount(): Promise<number> {
  return mongoose.connection.collection('bookings').countDocuments();
}

describe('BookingModel', () => {
  // "My bookings" looks bookings up by user (SPEC section 4).
  it('has an index on user', async () => {
    const indexes = await BookingModel.listIndexes();

    expect(indexes.map((index) => index.key)).toContainEqual({ user: 1 });
  });

  // Deleting an event checks its confirmed bookings inside a transaction (A-13); without this
  // index that check reads every booking.
  it('has an index on event and status', async () => {
    const indexes = await BookingModel.listIndexes();

    expect(indexes.map((index) => index.key)).toContainEqual({ event: 1, status: 1 });
  });

  it('stores a booking written through the factory as confirmed and not cancelled', async () => {
    await createBooking({ tickets: 2, unitPriceInPaise: 1000 });

    const stored = await mongoose.connection.collection('bookings').findOne();
    expect(stored).toMatchObject({
      tickets: 2,
      unitPriceInPaise: 1000,
      totalPriceInPaise: 2000,
      status: 'confirmed',
      cancelledAt: null,
    });
  });
});

describe('BookingModel rejects values the API would never store', () => {
  it.each<[string, CreateBookingOptions]>([
    ['0 tickets', { tickets: 0 }],
    ['decimal tickets', { tickets: 2.5 }],
    ['a negative unit price', { unitPriceInPaise: -1 }],
    ['a decimal unit price', { unitPriceInPaise: 10.5 }],
    ['a negative total price', { totalPriceInPaise: -1 }],
    ['a decimal total price', { totalPriceInPaise: 10.5 }],
    // Cast through unknown: the type allows only the two statuses, the database must too.
    ['an unknown status', { status: 'pending' as unknown as BookingStatus }],
  ])('rejects %s with a Mongoose ValidationError and stores nothing', async (_case, options) => {
    await expect(createBooking(options)).rejects.toThrow(mongoose.Error.ValidationError);

    expect(await storedBookingCount()).toBe(0);
  });
});
