import type { Express } from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Event } from '../../src/modules/events/event.repository';
import { createBooking, createEvent, createUser, tokenFor } from '../helpers/factories';
import type { TestBooking, TestUser } from '../helpers/factories';
import { FakeClock } from '../helpers/fake-clock';
import { buildTestApp } from '../helpers/test-app';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/test-db';

const NOW = '2026-12-01T10:00:00.000Z';

let clock: FakeClock;
let app: Express;

function myBookings(token: string) {
  return request(app).get('/api/bookings/me').set('Authorization', `Bearer ${token}`);
}

// What the API returns for a booking (SPEC 3.2), built from the factory's record and its event.
function expectedBooking(booking: TestBooking, event: Event) {
  return {
    id: booking.id,
    event: {
      id: event.id,
      code: event.code,
      name: event.name,
      venue: event.venue,
      startsAt: event.startsAt.toISOString(),
    },
    tickets: booking.tickets,
    unitPriceInPaise: booking.unitPriceInPaise,
    totalPriceInPaise: booking.totalPriceInPaise,
    status: booking.status,
    bookedAt: booking.bookedAt.toISOString(),
    cancelledAt: booking.cancelledAt?.toISOString() ?? null,
  };
}

beforeAll(connectTestDb);
beforeEach(() => {
  clock = new FakeClock(NOW);
  app = buildTestApp(clock);
});
afterEach(clearTestDb);
afterAll(closeTestDb);

describe('GET /api/bookings/me', () => {
  let caller: TestUser;
  let token: string;

  beforeEach(async () => {
    caller = await createUser();
    token = tokenFor(caller, clock);
  });

  it('returns 200 with an empty list when the caller has no bookings', async () => {
    await createBooking(); // another user's

    const response = await myBookings(token);

    expect(response.status).toBe(200);
    expect(response.body).toEqual([]);
  });

  it('returns 401 without a token', async () => {
    const response = await request(app).get('/api/bookings/me');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });

  it("returns only the caller's bookings, newest bookedAt first, cancelled ones included", async () => {
    const concert = await createEvent();
    const play = await createEvent({ category: 'theatre' });
    // Inserted out of order, so the order must come from the sort.
    const middle = await createBooking({
      userId: caller.id,
      eventId: concert.id,
      tickets: 2,
      bookedAt: new Date('2026-11-20T10:00:00.000Z'),
    });
    const oldest = await createBooking({
      userId: caller.id,
      eventId: play.id,
      status: 'cancelled',
      bookedAt: new Date('2026-11-10T10:00:00.000Z'),
      cancelledAt: new Date('2026-11-11T10:00:00.000Z'),
    });
    const newest = await createBooking({
      userId: caller.id,
      eventId: play.id,
      tickets: 3,
      unitPriceInPaise: 99900,
      bookedAt: new Date('2026-11-30T10:00:00.000Z'),
    });
    await createBooking({ eventId: concert.id }); // another user's

    const response = await myBookings(token);

    expect(response.status).toBe(200);
    expect(response.body).toEqual([
      expectedBooking(newest, play),
      expectedBooking(middle, concert),
      expectedBooking(oldest, play),
    ]);
  });

  // A-29: bookings made at the same instant come back by id, newest id first. The lower id is
  // inserted first, so insertion order alone would give the opposite order.
  it('orders bookings with the same bookedAt by id, descending', async () => {
    const event = await createEvent();
    const bookedAt = new Date('2026-11-20T10:00:00.000Z');
    const lower = await createBooking({
      id: '000000000000000000000001',
      userId: caller.id,
      eventId: event.id,
      bookedAt,
    });
    const higher = await createBooking({
      id: '000000000000000000000002',
      userId: caller.id,
      eventId: event.id,
      bookedAt,
    });

    const response = await myBookings(token);

    expect(response.body.map((booking: { id: string }) => booking.id)).toEqual([
      higher.id,
      lower.id,
    ]);
  });

  // D10: the booking outlives its event and then shows event: null; the others are unaffected.
  it('shows event: null for a booking whose event was deleted', async () => {
    const kept = await createEvent();
    const deleted = await createEvent();
    const keptBooking = await createBooking({
      userId: caller.id,
      eventId: kept.id,
      bookedAt: new Date('2026-11-20T10:00:00.000Z'),
    });
    const orphan = await createBooking({
      userId: caller.id,
      eventId: deleted.id,
      status: 'cancelled',
      bookedAt: new Date('2026-11-10T10:00:00.000Z'),
      cancelledAt: new Date('2026-11-11T10:00:00.000Z'),
    });
    await mongoose.connection
      .collection('events')
      .deleteOne({ _id: new mongoose.Types.ObjectId(deleted.id) });

    const response = await myBookings(token);

    expect(response.status).toBe(200);
    expect(response.body).toEqual([
      expectedBooking(keptBooking, kept),
      { ...expectedBooking(orphan, deleted), event: null },
    ]);
  });

  // A-6: the booking keeps the price it was made at, even after the event's price changes.
  it('shows the price at booking time after the event price changes', async () => {
    const admin = await createUser({ role: 'admin' });
    const event = await createEvent({ priceInPaise: 149900 });
    await request(app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${token}`)
      .send({ tickets: 2 })
      .expect(201);
    await request(app)
      .put(`/api/events/${event.id}`)
      .set('Authorization', `Bearer ${tokenFor(admin, clock)}`)
      .send({ priceInPaise: 99900 })
      .expect(200);

    const response = await myBookings(token);

    expect(response.body).toHaveLength(1);
    expect(response.body[0]).toMatchObject({ unitPriceInPaise: 149900, totalPriceInPaise: 299800 });
  });
});
