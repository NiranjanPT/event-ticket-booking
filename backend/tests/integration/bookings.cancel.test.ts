import type { Express } from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Role } from '../../src/modules/auth/user.repository';
import { createBooking, createEvent, createUser, tokenFor } from '../helpers/factories';
import { FakeClock } from '../helpers/fake-clock';
import { buildTestApp } from '../helpers/test-app';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/test-db';

const NOW = '2026-12-01T10:00:00.000Z';

let clock: FakeClock;
let app: Express;

// Read straight from the collections, so the tests see exactly what was persisted.
async function storedSeats(eventId: string): Promise<number | undefined> {
  const event = await mongoose.connection
    .collection('events')
    .findOne({ _id: new mongoose.Types.ObjectId(eventId) });
  return event?.seatsAvailable;
}

function storedBooking(bookingId: string) {
  return mongoose.connection
    .collection('bookings')
    .findOne({ _id: new mongoose.Types.ObjectId(bookingId) });
}

async function tokenAs(role: Role): Promise<{ userId: string; token: string }> {
  const user = await createUser({ role });
  return { userId: user.id, token: tokenFor(user, clock) };
}

function cancel(token: string, bookingId: string) {
  return request(app)
    .post(`/api/bookings/${bookingId}/cancel`)
    .set('Authorization', `Bearer ${token}`);
}

beforeAll(connectTestDb);
beforeEach(() => {
  clock = new FakeClock(NOW);
  app = buildTestApp(clock);
});
afterEach(clearTestDb);
afterAll(closeTestDb);

describe('POST /api/bookings/:id/cancel', () => {
  it('returns 200 with the cancelled booking, stores the cancellation and gives the seats back', async () => {
    const { userId, token } = await tokenAs('user');
    // 2 of 5 seats were taken by this booking; the factory doesn't move seats itself.
    const event = await createEvent({ seatsAvailable: 3, priceInPaise: 149900 });
    const booking = await createBooking({
      userId,
      eventId: event.id,
      tickets: 2,
      unitPriceInPaise: 149900,
      bookedAt: new Date('2026-11-30T10:00:00.000Z'),
    });

    const response = await cancel(token, booking.id);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      id: booking.id,
      event: {
        id: event.id,
        code: event.code,
        name: event.name,
        venue: event.venue,
        startsAt: event.startsAt.toISOString(),
      },
      tickets: 2,
      unitPriceInPaise: 149900,
      totalPriceInPaise: 299800,
      status: 'cancelled',
      bookedAt: '2026-11-30T10:00:00.000Z',
      cancelledAt: NOW,
    });
    expect(await storedSeats(event.id)).toBe(5);
    expect(await storedBooking(booking.id)).toMatchObject({
      status: 'cancelled',
      cancelledAt: new Date(NOW),
    });
  });

  // An admin is also a user (A-18).
  it('lets an admin cancel their own booking', async () => {
    const { userId, token } = await tokenAs('admin');
    const event = await createEvent({ seatsAvailable: 3 });
    const booking = await createBooking({ userId, eventId: event.id, tickets: 2 });

    const response = await cancel(token, booking.id);

    expect(response.status).toBe(200);
    expect(await storedSeats(event.id)).toBe(5);
  });
});
