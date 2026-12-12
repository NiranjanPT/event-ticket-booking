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

let clock: FakeClock;
let app: Express;

// Read straight from the collections, so the tests see exactly what was persisted.
function storedEvent(eventId: string) {
  return mongoose.connection
    .collection('events')
    .findOne({ _id: new mongoose.Types.ObjectId(eventId) });
}

function storedStatuses(eventId: string): Promise<string[]> {
  return mongoose.connection
    .collection('bookings')
    .find({ event: new mongoose.Types.ObjectId(eventId) })
    .map((booking) => booking.status as string)
    .toArray();
}

async function tokenAs(role: Role): Promise<string> {
  return tokenFor(await createUser({ role }), clock);
}

function deleteEvent(token: string, eventId: string) {
  return request(app).delete(`/api/events/${eventId}`).set('Authorization', `Bearer ${token}`);
}

beforeAll(connectTestDb);
beforeEach(() => {
  clock = new FakeClock(NOW);
  app = buildTestApp(clock);
});
afterEach(clearTestDb);
afterAll(closeTestDb);

describe('DELETE /api/events/:id', () => {
  it('returns 204 with no body and removes the event', async () => {
    const token = await tokenAs('admin');
    const event = await createEvent();

    const response = await deleteEvent(token, event.id);

    expect(response.status).toBe(204);
    expect(response.text).toBe('');
    expect(await storedEvent(event.id)).toBeNull();
  });

  it('returns 401 without a token and keeps the event', async () => {
    const event = await createEvent();

    const response = await request(app).delete(`/api/events/${event.id}`);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
    expect(await storedEvent(event.id)).not.toBeNull();
  });

  it('returns 403 for a user and keeps the event', async () => {
    const token = await tokenAs('user');
    const event = await createEvent();

    const response = await deleteEvent(token, event.id);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
    expect(await storedEvent(event.id)).not.toBeNull();
  });

  it.each([
    ['an unknown id', UNKNOWN_ID],
    ['a malformed id', 'not-an-id'],
  ])('returns 404 EVENT_NOT_FOUND for %s', async (_case, id) => {
    const token = await tokenAs('admin');

    const response = await deleteEvent(token, id);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('EVENT_NOT_FOUND');
  });

  // A-13: confirmed ticket holders must not lose their event without warning.
  it.each<[string, ('confirmed' | 'cancelled')[]]>([
    ['one confirmed booking', ['confirmed']],
    ['confirmed and cancelled bookings', ['cancelled', 'confirmed']],
  ])(
    'returns 409 EVENT_HAS_BOOKINGS for an event with %s and changes nothing',
    async (_case, statuses) => {
      const token = await tokenAs('admin');
      const event = await createEvent();
      for (const status of statuses) {
        await createBooking({ eventId: event.id, status });
      }

      const response = await deleteEvent(token, event.id);

      expect(response.status).toBe(409);
      expect(response.body.error).toEqual({
        code: 'EVENT_HAS_BOOKINGS',
        message: 'Event has confirmed bookings',
      });
      expect(await storedEvent(event.id)).not.toBeNull();
      expect(await storedStatuses(event.id)).toEqual(statuses);
    },
  );

  // A-13 and D10: cancelled bookings don't block the delete; they keep their history and then
  // show event: null.
  it('deletes an event with only cancelled bookings, which then show event: null', async () => {
    const token = await tokenAs('admin');
    const holder = await createUser();
    const event = await createEvent();
    const booking = await createBooking({
      userId: holder.id,
      eventId: event.id,
      status: 'cancelled',
      cancelledAt: new Date('2026-11-30T10:00:00.000Z'),
    });

    const response = await deleteEvent(token, event.id);

    expect(response.status).toBe(204);
    expect(await storedEvent(event.id)).toBeNull();
    const mine = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${tokenFor(holder, clock)}`);
    expect(mine.body).toEqual([
      expect.objectContaining({ id: booking.id, status: 'cancelled', event: null }),
    ]);
  });
});
