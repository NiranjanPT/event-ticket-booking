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
