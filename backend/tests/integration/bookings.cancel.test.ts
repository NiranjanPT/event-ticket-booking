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
const UNKNOWN_ID = '507f1f77bcf86cd799439011';
// 30 minutes after NOW, so a token issued at NOW is still valid when the clock reaches it (D23).
const SOON = '2026-12-01T10:30:00.000Z';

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

// Every refusal must leave both documents exactly as they were.
async function expectUnchanged(
  booking: { id: string; status: string; cancelledAt: Date | null },
  eventId: string,
  seats: number,
) {
  expect(await storedSeats(eventId)).toBe(seats);
  expect(await storedBooking(booking.id)).toMatchObject({
    status: booking.status,
    cancelledAt: booking.cancelledAt,
  });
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

  it('returns 401 without a token and changes nothing', async () => {
    const event = await createEvent({ seatsAvailable: 3 });
    const booking = await createBooking({ eventId: event.id, tickets: 2 });

    const response = await request(app).post(`/api/bookings/${booking.id}/cancel`);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
    await expectUnchanged(booking, event.id, 3);
  });

  it.each([
    ['an unknown id', UNKNOWN_ID],
    ['a malformed id', 'not-an-id'],
  ])('returns 404 BOOKING_NOT_FOUND for %s and changes nothing', async (_case, id) => {
    const { userId, token } = await tokenAs('user');
    const event = await createEvent({ seatsAvailable: 3 });
    const booking = await createBooking({ userId, eventId: event.id, tickets: 2 });

    const response = await cancel(token, id);

    expect(response.status).toBe(404);
    expect(response.body.error).toEqual({
      code: 'BOOKING_NOT_FOUND',
      message: 'Booking not found',
    });
    await expectUnchanged(booking, event.id, 3);
  });

  // A-10: only the owner can cancel, and the id of someone else's booking is never confirmed.
  it("returns 404 BOOKING_NOT_FOUND for another user's booking and changes nothing", async () => {
    const { token } = await tokenAs('user');
    const event = await createEvent({ seatsAvailable: 3 });
    const othersBooking = await createBooking({ eventId: event.id, tickets: 2 });

    const response = await cancel(token, othersBooking.id);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('BOOKING_NOT_FOUND');
    await expectUnchanged(othersBooking, event.id, 3);
  });

  // A-11: the second cancel matches nothing, so the seats come back only once.
  it('returns 409 ALREADY_CANCELLED for a second cancel and gives the seats back only once', async () => {
    const { userId, token } = await tokenAs('user');
    const event = await createEvent({ seatsAvailable: 3 });
    const booking = await createBooking({ userId, eventId: event.id, tickets: 2 });
    await cancel(token, booking.id).expect(200);

    const response = await cancel(token, booking.id);

    expect(response.status).toBe(409);
    expect(response.body.error).toEqual({
      code: 'ALREADY_CANCELLED',
      message: 'Booking is already cancelled',
    });
    await expectUnchanged(
      { ...booking, status: 'cancelled', cancelledAt: new Date(NOW) },
      event.id,
      5,
    );
  });

  // BR-5: the booking's own update has already matched when the event refuses the seats, so
  // that update must be undone too.
  it.each([
    ['exactly at its start', SOON],
    ['1 ms after its start', '2026-12-01T10:30:00.001Z'],
  ])(
    'returns 409 EVENT_ALREADY_STARTED when cancelling %s and changes nothing',
    async (_case, now) => {
      const { userId, token } = await tokenAs('user');
      const event = await createEvent({ startsAt: new Date(SOON), seatsAvailable: 3 });
      const booking = await createBooking({ userId, eventId: event.id, tickets: 2 });
      clock.set(now);

      const response = await cancel(token, booking.id);

      expect(response.status).toBe(409);
      expect(response.body.error).toEqual({
        code: 'EVENT_ALREADY_STARTED',
        message: 'Event has already started',
      });
      await expectUnchanged(booking, event.id, 3);
    },
  );

  // A-23: "already cancelled" is reported before "started".
  it('returns 409 ALREADY_CANCELLED for a cancelled booking whose event has started', async () => {
    const { userId, token } = await tokenAs('user');
    const event = await createEvent({ startsAt: new Date(SOON), seatsAvailable: 5 });
    const booking = await createBooking({
      userId,
      eventId: event.id,
      tickets: 2,
      status: 'cancelled',
      cancelledAt: new Date('2026-11-30T10:00:00.000Z'),
    });
    clock.set(SOON);

    const response = await cancel(token, booking.id);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('ALREADY_CANCELLED');
    await expectUnchanged(booking, event.id, 5);
  });
});
