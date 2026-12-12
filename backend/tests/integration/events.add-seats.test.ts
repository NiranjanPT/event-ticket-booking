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
const UNKNOWN_ID = '507f1f77bcf86cd799439011';
const SEATS_RULE = 'must be an integer of at least 1';
const SEATS_CAP_RULE = 'must be at most 10000';

let clock: FakeClock;
let app: Express;

// Read straight from the collection, so the tests see exactly what was persisted.
async function storedSeats(eventId: string): Promise<number | undefined> {
  const event = await mongoose.connection
    .collection('events')
    .findOne({ _id: new mongoose.Types.ObjectId(eventId) });
  return event?.seatsAvailable;
}

async function tokenAs(role: Role): Promise<string> {
  return tokenFor(await createUser({ role }), clock);
}

function addSeats(token: string, eventId: string, body?: unknown) {
  const req = request(app)
    .post(`/api/events/${eventId}/add-seats`)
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

describe('POST /api/events/:id/add-seats', () => {
  it('returns 200 with the updated event and stores the new seat count', async () => {
    const token = await tokenAs('admin');
    const event = await createEvent({ seatsAvailable: 5 });

    const response = await addSeats(token, event.id, { seats: 3 });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      id: event.id,
      code: event.code,
      name: event.name,
      venue: event.venue,
      category: event.category,
      startsAt: event.startsAt.toISOString(),
      priceInPaise: event.priceInPaise,
      seatsAvailable: 8,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
    expect(await storedSeats(event.id)).toBe(8);
  });

  it('adds seats to a sold-out event', async () => {
    const token = await tokenAs('admin');
    const event = await createEvent({ seatsAvailable: 0 });

    const response = await addSeats(token, event.id, { seats: 3 });

    expect(response.status).toBe(200);
    expect(await storedSeats(event.id)).toBe(3);
  });

  it('accepts 10000 seats, the cap', async () => {
    const token = await tokenAs('admin');
    const event = await createEvent({ seatsAvailable: 5 });

    const response = await addSeats(token, event.id, { seats: 10000 });

    expect(response.status).toBe(200);
    expect(await storedSeats(event.id)).toBe(10005);
  });

  it('returns 401 without a token and keeps the seats', async () => {
    const event = await createEvent({ seatsAvailable: 5 });

    const response = await request(app)
      .post(`/api/events/${event.id}/add-seats`)
      .send({ seats: 3 });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
    expect(await storedSeats(event.id)).toBe(5);
  });

  it('returns 403 for a user and keeps the seats', async () => {
    const token = await tokenAs('user');
    const event = await createEvent({ seatsAvailable: 5 });

    const response = await addSeats(token, event.id, { seats: 3 });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
    expect(await storedSeats(event.id)).toBe(5);
  });

  // The role is checked before the body (SPEC section 1).
  it('returns 403 before 400 for a user with an invalid body', async () => {
    const token = await tokenAs('user');
    const event = await createEvent({ seatsAvailable: 5 });

    const response = await addSeats(token, event.id, { seats: 0 });

    expect(response.status).toBe(403);
  });

  it.each<[string, unknown, string]>([
    ['0', { seats: 0 }, SEATS_RULE],
    ['-1', { seats: -1 }, SEATS_RULE],
    ['2.5', { seats: 2.5 }, SEATS_RULE],
    ['the string "2"', { seats: '2' }, SEATS_RULE],
    ['null', { seats: null }, SEATS_RULE],
    ['true', { seats: true }, SEATS_RULE],
    ['a missing seats key', {}, SEATS_RULE],
    ['10001 (above the cap)', { seats: 10001 }, SEATS_CAP_RULE],
    ['2^53 (not a safe integer)', { seats: 2 ** 53 }, SEATS_CAP_RULE],
  ])('returns 400 INVALID_SEAT_COUNT for %s and keeps the seats', async (_case, body, rule) => {
    const token = await tokenAs('admin');
    const event = await createEvent({ seatsAvailable: 5 });

    const response = await addSeats(token, event.id, body);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: {
        code: 'INVALID_SEAT_COUNT',
        message: 'Seats must be a whole number from 1 to 10000',
        details: { seats: rule },
      },
    });
    expect(await storedSeats(event.id)).toBe(5);
  });

  it('returns 400 INVALID_SEAT_COUNT when no body is sent', async () => {
    const token = await tokenAs('admin');
    const event = await createEvent({ seatsAvailable: 5 });

    const response = await addSeats(token, event.id);

    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({
      code: 'INVALID_SEAT_COUNT',
      details: { body: 'must be a JSON object' },
    });
    expect(await storedSeats(event.id)).toBe(5);
  });

  // The body is checked before the event is looked up (SPEC section 1).
  it('returns 400 before 404 for an invalid body on an unknown event', async () => {
    const token = await tokenAs('admin');

    const response = await addSeats(token, UNKNOWN_ID, { seats: 0 });

    expect(response.status).toBe(400);
  });

  it.each([
    ['an unknown id', UNKNOWN_ID],
    ['a malformed id', 'not-an-id'],
  ])('returns 404 EVENT_NOT_FOUND for %s', async (_case, id) => {
    const token = await tokenAs('admin');

    const response = await addSeats(token, id, { seats: 3 });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('EVENT_NOT_FOUND');
  });

  it.each([
    ['exactly now', NOW],
    ['a day ago', '2026-11-30T10:00:00.000Z'],
  ])(
    'returns 409 EVENT_ALREADY_STARTED for an event that started %s and keeps the seats',
    async (_case, startsAt) => {
      const token = await tokenAs('admin');
      const event = await createEvent({ startsAt: new Date(startsAt), seatsAvailable: 5 });

      const response = await addSeats(token, event.id, { seats: 3 });

      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('EVENT_ALREADY_STARTED');
      expect(await storedSeats(event.id)).toBe(5);
    },
  );
});
