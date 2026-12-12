import type { Express } from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Role } from '../../src/modules/auth/user.repository';
import { createEvent, createUser, tokenFor } from '../helpers/factories';
import { FakeClock } from '../helpers/fake-clock';
import { buildTestApp } from '../helpers/test-app';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/test-db';

const NOW = '2026-12-01T10:00:00.000Z';
const OBJECT_ID = /^[0-9a-f]{24}$/;

let clock: FakeClock;
let app: Express;

// Read straight from the collections, so the tests see exactly what was persisted.
async function storedSeats(eventId: string): Promise<number | undefined> {
  const event = await mongoose.connection
    .collection('events')
    .findOne({ _id: new mongoose.Types.ObjectId(eventId) });
  return event?.seatsAvailable;
}

function storedBookings() {
  return mongoose.connection.collection('bookings').find().toArray();
}

async function tokenAs(role: Role): Promise<{ userId: string; token: string }> {
  const user = await createUser({ role });
  return { userId: user.id, token: tokenFor(user, clock) };
}

function book(token: string, eventId: string, body?: unknown) {
  const req = request(app)
    .post(`/api/events/${eventId}/book`)
    .set('Authorization', `Bearer ${token}`);
  return body === undefined ? req : req.send(body as object);
}

beforeAll(connectTestDb);
beforeEach(() => {
  clock = new FakeClock(NOW);
  app = buildTestApp(clock);
});
afterEach(clearTestDb);
afterAll(closeTestDb);

describe('POST /api/events/:id/book', () => {
  it('returns 201 with the booking, takes the seats and stores the booking', async () => {
    const { userId, token } = await tokenAs('user');
    const event = await createEvent({ priceInPaise: 149900, seatsAvailable: 5 });

    const response = await book(token, event.id, { tickets: 2 });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      id: expect.stringMatching(OBJECT_ID),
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
      status: 'confirmed',
      bookedAt: NOW,
      cancelledAt: null,
    });
    expect(await storedSeats(event.id)).toBe(3);

    const stored = await storedBookings();
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      _id: new mongoose.Types.ObjectId(response.body.id as string),
      user: new mongoose.Types.ObjectId(userId),
      event: new mongoose.Types.ObjectId(event.id),
      tickets: 2,
      unitPriceInPaise: 149900,
      totalPriceInPaise: 299800,
      status: 'confirmed',
      bookedAt: new Date(NOW),
      cancelledAt: null,
    });
  });

  // An admin is also a user (A-18).
  it('lets an admin book', async () => {
    const { token } = await tokenAs('admin');
    const event = await createEvent({ seatsAvailable: 5 });

    const response = await book(token, event.id, { tickets: 1 });

    expect(response.status).toBe(201);
    expect(await storedSeats(event.id)).toBe(4);
  });

  it('returns 401 without a token and leaves the seats unchanged', async () => {
    const event = await createEvent({ seatsAvailable: 5 });

    const response = await request(app).post(`/api/events/${event.id}/book`).send({ tickets: 1 });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
    expect(await storedSeats(event.id)).toBe(5);
    expect(await storedBookings()).toEqual([]);
  });
});

describe('POST /api/events/:id/book with an invalid ticket count', () => {
  const INVALID_COUNT = {
    code: 'INVALID_TICKET_COUNT',
    message: 'Tickets must be a whole number of at least 1',
  };

  it.each<[string, object]>([
    ['the string "2"', { tickets: '2' }],
    ['2.5', { tickets: 2.5 }],
    ['0', { tickets: 0 }],
    ['-1', { tickets: -1 }],
    ['null', { tickets: null }],
    ['a missing key', {}],
  ])('returns 400 for %s and leaves the seats unchanged', async (_case, body) => {
    const { token } = await tokenAs('user');
    const event = await createEvent({ seatsAvailable: 5 });

    const response = await book(token, event.id, body);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { ...INVALID_COUNT, details: { tickets: 'must be an integer of at least 1' } },
    });
    expect(await storedSeats(event.id)).toBe(5);
    expect(await storedBookings()).toEqual([]);
  });

  it('returns 400 when no body is sent', async () => {
    const { token } = await tokenAs('user');
    const event = await createEvent({ seatsAvailable: 5 });

    const response = await book(token, event.id);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { ...INVALID_COUNT, details: { body: 'must be a JSON object' } },
    });
    expect(await storedSeats(event.id)).toBe(5);
  });

  // A-23: the count is checked before the event is looked up.
  it('returns 400 before 404 for a bad count on an unknown event', async () => {
    const { token } = await tokenAs('user');

    const response = await book(token, 'not-an-id', { tickets: 0 });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_TICKET_COUNT');
  });
});

describe('POST /api/events/:id/book refusals', () => {
  // A malformed id can't exist, so it means the same as an unknown one (A-22).
  it.each([
    ['a malformed id', 'not-an-id'],
    ['an unknown ObjectId', '64b7f0c2a1b2c3d4e5f60718'],
  ])('returns 404 EVENT_NOT_FOUND for %s and stores nothing', async (_case, id) => {
    const { token } = await tokenAs('user');
    const other = await createEvent({ seatsAvailable: 5 });

    const response = await book(token, id, { tickets: 1 });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: 'EVENT_NOT_FOUND', message: 'Event not found' },
    });
    expect(await storedSeats(other.id)).toBe(5);
    expect(await storedBookings()).toEqual([]);
  });

  // Starting exactly now counts as started (SPEC section 1).
  it.each([
    ['exactly now', NOW],
    ['in the past', '2026-11-30T10:00:00.000Z'],
  ])('returns 409 EVENT_ALREADY_STARTED for an event starting %s', async (_case, startsAt) => {
    const { token } = await tokenAs('user');
    const event = await createEvent({ startsAt: new Date(startsAt), seatsAvailable: 5 });

    const response = await book(token, event.id, { tickets: 1 });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: { code: 'EVENT_ALREADY_STARTED', message: 'Event has already started' },
    });
    expect(await storedSeats(event.id)).toBe(5);
    expect(await storedBookings()).toEqual([]);
  });

  it.each([
    ['more tickets than seats', 5, 6],
    ['a sold-out event', 0, 1],
  ])('returns 409 NOT_ENOUGH_SEATS for %s', async (_case, seatsAvailable, tickets) => {
    const { token } = await tokenAs('user');
    const event = await createEvent({ seatsAvailable });

    const response = await book(token, event.id, { tickets });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: { code: 'NOT_ENOUGH_SEATS', message: 'Not enough seats available' },
    });
    expect(await storedSeats(event.id)).toBe(seatsAvailable);
    expect(await storedBookings()).toEqual([]);
  });

  it('books every remaining seat', async () => {
    const { token } = await tokenAs('user');
    const event = await createEvent({ seatsAvailable: 3 });

    const response = await book(token, event.id, { tickets: 3 });

    expect(response.status).toBe(201);
    expect(await storedSeats(event.id)).toBe(0);
  });

  // A-23: "started" is reported before "not enough seats".
  it('returns EVENT_ALREADY_STARTED for an event that has started and is sold out', async () => {
    const { token } = await tokenAs('user');
    const event = await createEvent({ startsAt: new Date(NOW), seatsAvailable: 0 });

    const response = await book(token, event.id, { tickets: 1 });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EVENT_ALREADY_STARTED');
    expect(await storedSeats(event.id)).toBe(0);
  });
});
