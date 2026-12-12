import type { Express } from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Role } from '../../src/modules/auth/user.repository';
import type { Event } from '../../src/modules/events/event.repository';
import { createEvent, createUser, tokenFor } from '../helpers/factories';
import { FakeClock } from '../helpers/fake-clock';
import { buildTestApp } from '../helpers/test-app';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/test-db';

const NOW = '2026-12-01T10:00:00.000Z';
const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

let clock: FakeClock;
let app: Express;

// Reads the raw document, so the tests see exactly what was persisted.
function findStoredEvent(id: string) {
  return mongoose.connection.collection('events').findOne({ _id: new mongoose.Types.ObjectId(id) });
}

// The event as the API returns it: dates become ISO strings.
function asJson(event: Event) {
  return JSON.parse(JSON.stringify(event)) as Record<string, unknown>;
}

async function tokenAs(role: Role): Promise<string> {
  return tokenFor(await createUser({ role }), clock);
}

async function updateEventAs(role: Role, id: string, body?: object) {
  const req = request(app)
    .put(`/api/events/${id}`)
    .set('Authorization', `Bearer ${await tokenAs(role)}`);
  return body === undefined ? req : req.send(body);
}

beforeAll(connectTestDb);
beforeEach(() => {
  clock = new FakeClock(NOW);
  app = buildTestApp(clock);
});
afterEach(clearTestDb);
afterAll(closeTestDb);

describe('PUT /api/events/:id as an admin', () => {
  it.each<[string, Record<string, unknown>]>([
    ['code', { code: 'ROCK25' }],
    ['name', { name: 'Rock Night II' }],
    ['venue', { venue: 'Jio World Garden, Mumbai' }],
    ['category', { category: 'theatre' }],
    ['startsAt', { startsAt: '2026-12-31T18:00:00.000Z' }],
    ['priceInPaise', { priceInPaise: 99900 }],
  ])('changes only %s and returns 200 with the updated event', async (_field, change) => {
    const event = await createEvent();

    const response = await updateEventAs('admin', event.id, change);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      ...asJson(event),
      ...change,
      updatedAt: expect.stringMatching(ISO_DATE),
    });
  });

  it.each<[string, Record<string, unknown>, Record<string, unknown>]>([
    ['code', { code: 'ROCK25' }, { code: 'ROCK25' }],
    [
      'startsAt',
      { startsAt: '2026-12-31T18:00:00.000Z' },
      { startsAt: new Date('2026-12-31T18:00:00.000Z') },
    ],
    ['priceInPaise', { priceInPaise: 99900 }, { priceInPaise: 99900 }],
  ])('stores the new %s', async (_field, change, stored) => {
    const event = await createEvent();

    const response = await updateEventAs('admin', event.id, change);

    expect(response.status).toBe(200);
    expect(await findStoredEvent(event.id)).toMatchObject({
      name: event.name,
      seatsAvailable: event.seatsAvailable,
      ...stored,
    });
  });

  it('trims and uppercases a new code', async () => {
    const event = await createEvent();

    const response = await updateEventAs('admin', event.id, { code: '  rock25 ' });

    expect(response.status).toBe(200);
    expect(response.body.code).toBe('ROCK25');
  });

  it('accepts a startsAt with a time-zone offset and returns it in UTC', async () => {
    const event = await createEvent();

    const response = await updateEventAs('admin', event.id, {
      startsAt: '2026-12-31T23:30:00+05:30',
    });

    expect(response.status).toBe(200);
    expect(response.body.startsAt).toBe('2026-12-31T18:00:00.000Z');
  });

  it('drops unknown fields instead of storing them', async () => {
    const event = await createEvent();

    const response = await updateEventAs('admin', event.id, {
      name: 'Rock Night II',
      sponsor: 'Acme',
    });

    expect(response.status).toBe(200);
    expect(response.body).not.toHaveProperty('sponsor');
    expect(await findStoredEvent(event.id)).not.toHaveProperty('sponsor');
  });
});

describe('PUT /api/events/:id access', () => {
  it('returns 401 UNAUTHORIZED without a token and changes nothing', async () => {
    const event = await createEvent();

    const response = await request(app)
      .put(`/api/events/${event.id}`)
      .send({ name: 'Rock Night II' });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
    expect(await findStoredEvent(event.id)).toMatchObject({ name: event.name });
  });

  it('returns 403 FORBIDDEN for a user and changes nothing', async () => {
    const event = await createEvent();

    const response = await updateEventAs('user', event.id, { name: 'Rock Night II' });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
    expect(await findStoredEvent(event.id)).toMatchObject({ name: event.name });
  });

  // The role is checked before the body and the id (SPEC section 1).
  it('returns 403 for a user even with an invalid body and a malformed id', async () => {
    const response = await updateEventAs('user', 'not-an-id', { seatsAvailable: -5 });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });
});

describe('PUT /api/events/:id with an id that matches no event', () => {
  // An id that can't exist and one that doesn't exist mean the same to the client (A-22).
  it.each([
    ['a malformed id', 'not-an-id'],
    ['a short number', '123'],
    ['the word search', 'search'],
    ['an unknown ObjectId', '0123456789abcdef01234567'],
  ])('returns 404 EVENT_NOT_FOUND for %s', async (_case, id) => {
    const response = await updateEventAs('admin', id, { name: 'Rock Night II' });

    expect(response.status).toBe(404);
    expect(response.body.error).toEqual({ code: 'EVENT_NOT_FOUND', message: 'Event not found' });
  });
});

describe('PUT /api/events/:id with an invalid body', () => {
  const INTEGER_RULE = 'must be an integer of at least 0';
  const DATE_RULE = 'must be an ISO-8601 date-time';
  const SEATS_RULE = 'cannot be changed here; use add-seats';
  const EMPTY_RULE = 'must include at least one field to update';

  it.each<[string, object, Record<string, string>]>([
    // Seats change only through add-seats and bookings (D11, A-5).
    ['seatsAvailable alone', { seatsAvailable: 50 }, { seatsAvailable: SEATS_RULE }],
    [
      'seatsAvailable with a valid field',
      { name: 'Rock Night II', seatsAvailable: 50 },
      { seatsAvailable: SEATS_RULE },
    ],
    ['an empty body', {}, { body: EMPTY_RULE }],
    // Unknown keys are dropped first, so nothing is left to update.
    ['only unknown fields', { sponsor: 'Acme' }, { body: EMPTY_RULE }],
    // The create rules apply to every field that is sent.
    ['a blank code', { code: '   ' }, { code: 'is required' }],
    ['a blank name', { name: '   ' }, { name: 'is required' }],
    [
      'an unknown category',
      { category: 'opera' },
      { category: 'must be one of concert, conference, sports, theatre' },
    ],
    ['an invalid date', { startsAt: 'not-a-date' }, { startsAt: DATE_RULE }],
    ['a date without a time', { startsAt: '2026-12-24' }, { startsAt: DATE_RULE }],
    ['a negative price', { priceInPaise: -1 }, { priceInPaise: INTEGER_RULE }],
    ['a decimal price', { priceInPaise: 10.5 }, { priceInPaise: INTEGER_RULE }],
    ['a price sent as a string', { priceInPaise: '100' }, { priceInPaise: INTEGER_RULE }],
    ['a null price', { priceInPaise: null }, { priceInPaise: INTEGER_RULE }],
  ])('returns 400 VALIDATION_ERROR for %s and changes nothing', async (_case, body, details) => {
    const event = await createEvent();

    const response = await updateEventAs('admin', event.id, body);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: 'VALIDATION_ERROR', message: 'Request validation failed', details },
    });
    expect(await findStoredEvent(event.id)).toMatchObject({
      code: event.code,
      name: event.name,
      seatsAvailable: event.seatsAvailable,
      priceInPaise: event.priceInPaise,
    });
  });

  it('returns 400 VALIDATION_ERROR when there is no body at all', async () => {
    const event = await createEvent();

    const response = await updateEventAs('admin', event.id);

    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({
      code: 'VALIDATION_ERROR',
      details: { body: 'must be a JSON object' },
    });
  });

  // The body is validated before the event is looked up (SPEC section 1).
  it('returns 400, not 404, for an invalid body on an unknown id', async () => {
    const response = await updateEventAs('admin', '0123456789abcdef01234567', {
      seatsAvailable: 50,
    });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual({ seatsAvailable: SEATS_RULE });
  });
});

describe('PUT /api/events/:id and the start time', () => {
  // 'Now' is the app's FakeClock (D24), so these tests do not depend on the real date.
  it.each([
    ['exactly now', NOW],
    ['in the past', '2026-11-30T10:00:00.000Z'],
  ])(
    'returns 400 VALIDATION_ERROR for a startsAt %s and changes nothing',
    async (_case, startsAt) => {
      const event = await createEvent();

      const response = await updateEventAs('admin', event.id, { startsAt });

      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          details: { startsAt: 'must be in the future' },
        },
      });
      expect(await findStoredEvent(event.id)).toMatchObject({ startsAt: event.startsAt });
    },
  );

  // An admin can still fix a typo on an event that has started (A-4).
  it('renames an event that has already started', async () => {
    const started = await createEvent({ startsAt: new Date('2026-11-01T10:00:00.000Z') });

    const response = await updateEventAs('admin', started.id, { name: 'Rock Night (fixed typo)' });

    expect(response.status).toBe(200);
    expect(response.body.name).toBe('Rock Night (fixed typo)');
  });

  it('moves an event that has already started to a future start', async () => {
    const started = await createEvent({ startsAt: new Date('2026-11-01T10:00:00.000Z') });

    const response = await updateEventAs('admin', started.id, {
      startsAt: '2026-12-20T10:00:00.000Z',
    });

    expect(response.status).toBe(200);
    expect(response.body.startsAt).toBe('2026-12-20T10:00:00.000Z');
  });

  // A past startsAt is a validation error, which comes before existence (SPEC section 1).
  it('returns 400, not 404, for a past startsAt on an unknown id', async () => {
    const response = await updateEventAs('admin', '0123456789abcdef01234567', {
      startsAt: '2026-11-30T10:00:00.000Z',
    });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual({ startsAt: 'must be in the future' });
  });
});

describe('PUT /api/events/:id with a code', () => {
  it.each([
    ['the same code', 'TAKEN1'],
    ['the code in another case', 'taken1'],
    ['the code with padding', '  Taken1 '],
  ])(
    "returns 409 EVENT_CODE_TAKEN for another event's code: %s, and changes nothing",
    async (_case, code) => {
      await createEvent({ code: 'TAKEN1' });
      const event = await createEvent({ code: 'MINE1' });

      const response = await updateEventAs('admin', event.id, { code });

      expect(response.status).toBe(409);
      expect(response.body.error).toEqual({
        code: 'EVENT_CODE_TAKEN',
        message: 'Event code is already in use',
      });
      expect(await findStoredEvent(event.id)).toMatchObject({ code: 'MINE1' });
    },
  );

  // Its own code is not a conflict, in any case (BR-1).
  it('keeps its own code sent in another case', async () => {
    const event = await createEvent({ code: 'MINE1' });

    const response = await updateEventAs('admin', event.id, { code: 'mine1', name: 'Renamed' });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ code: 'MINE1', name: 'Renamed' });
  });

  // Existence is checked before state rules (SPEC section 1).
  it('returns 404, not 409, for a taken code on an unknown id', async () => {
    await createEvent({ code: 'TAKEN1' });

    const response = await updateEventAs('admin', '0123456789abcdef01234567', { code: 'TAKEN1' });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('EVENT_NOT_FOUND');
  });
});
