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
const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

const rockNight = {
  code: 'ROCK24',
  name: 'Rock Night',
  venue: 'NSCI Dome, Mumbai',
  category: 'concert',
  startsAt: '2026-12-24T14:30:00.000Z',
  priceInPaise: 149900,
  seatsAvailable: 500,
};

let clock: FakeClock;
let app: Express;

// Reads the raw documents, so the tests see exactly what was persisted.
function findStoredEvents() {
  return mongoose.connection.collection('events').find().toArray();
}

async function tokenAs(role: Role): Promise<string> {
  return tokenFor(await createUser({ role }), clock);
}

async function createEventAs(role: Role, body: object) {
  return request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${await tokenAs(role)}`)
    .send(body);
}

beforeAll(connectTestDb);
beforeEach(() => {
  clock = new FakeClock(NOW);
  app = buildTestApp(clock);
});
afterEach(clearTestDb);
afterAll(closeTestDb);

describe('POST /api/events as an admin', () => {
  it('returns 201 with the event, exposing id instead of _id', async () => {
    const response = await createEventAs('admin', rockNight);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      id: expect.stringMatching(/^[0-9a-f]{24}$/),
      ...rockNight,
      createdAt: expect.stringMatching(ISO_DATE),
      updatedAt: expect.stringMatching(ISO_DATE),
    });
  });

  it('stores the event with startsAt as a date', async () => {
    const response = await createEventAs('admin', rockNight);

    expect(response.status).toBe(201);
    const stored = await findStoredEvents();
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      ...rockNight,
      startsAt: new Date(rockNight.startsAt),
    });
  });

  it('trims and uppercases the code before storing it', async () => {
    const response = await createEventAs('admin', { ...rockNight, code: '  rock24 ' });

    expect(response.status).toBe(201);
    expect(response.body.code).toBe('ROCK24');
    const stored = await findStoredEvents();
    expect(stored[0]?.code).toBe('ROCK24');
  });

  it('accepts a startsAt with a time-zone offset and returns it in UTC', async () => {
    const response = await createEventAs('admin', {
      ...rockNight,
      startsAt: '2026-12-24T20:00:00+05:30',
    });

    expect(response.status).toBe(201);
    expect(response.body.startsAt).toBe('2026-12-24T14:30:00.000Z');
  });
});

describe('POST /api/events access', () => {
  it('returns 401 UNAUTHORIZED without a token and stores nothing', async () => {
    const response = await request(app).post('/api/events').send(rockNight);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
    expect(await findStoredEvents()).toHaveLength(0);
  });

  it('returns 403 FORBIDDEN for a user and stores nothing', async () => {
    const response = await createEventAs('user', rockNight);

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      error: { code: 'FORBIDDEN', message: 'Admin access required' },
    });
    expect(await findStoredEvents()).toHaveLength(0);
  });

  // The role is checked before the body (SPEC section 1), so a user learns nothing about validation.
  it('returns 403 for a user even when the body is invalid', async () => {
    const response = await createEventAs('user', { name: 'No code' });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });
});

describe('POST /api/events with an invalid body', () => {
  const INTEGER_RULE = 'must be an integer of at least 0';
  const DATE_RULE = 'must be an ISO-8601 date-time';
  const { name: _name, ...withoutName } = rockNight;

  it.each([
    ['a missing name', withoutName, { name: 'is required' }],
    ['a blank code', { ...rockNight, code: '   ' }, { code: 'is required' }],
    ['a blank venue', { ...rockNight, venue: '   ' }, { venue: 'is required' }],
    [
      'an unknown category',
      { ...rockNight, category: 'opera' },
      { category: 'must be one of concert, conference, sports, theatre' },
    ],
    ['a negative price', { ...rockNight, priceInPaise: -1 }, { priceInPaise: INTEGER_RULE }],
    ['a decimal price', { ...rockNight, priceInPaise: 10.5 }, { priceInPaise: INTEGER_RULE }],
    [
      'a price sent as a string',
      { ...rockNight, priceInPaise: '100' },
      { priceInPaise: INTEGER_RULE },
    ],
    ['negative seats', { ...rockNight, seatsAvailable: -1 }, { seatsAvailable: INTEGER_RULE }],
    ['decimal seats', { ...rockNight, seatsAvailable: 2.5 }, { seatsAvailable: INTEGER_RULE }],
    ['an invalid date', { ...rockNight, startsAt: 'not-a-date' }, { startsAt: DATE_RULE }],
    ['a date without a time', { ...rockNight, startsAt: '2026-12-24' }, { startsAt: DATE_RULE }],
  ])('returns 400 VALIDATION_ERROR for %s and stores nothing', async (_case, body, details) => {
    const response = await createEventAs('admin', body);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: 'VALIDATION_ERROR', message: 'Request validation failed', details },
    });
    expect(await findStoredEvents()).toHaveLength(0);
  });

  // "Now" is the app's FakeClock, so this test does not depend on the real date (A-3, D5).
  it('returns 400 VALIDATION_ERROR when startsAt is not in the future', async () => {
    const response = await createEventAs('admin', { ...rockNight, startsAt: NOW });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: { startsAt: 'must be in the future' },
      },
    });
    expect(await findStoredEvents()).toHaveLength(0);
  });

  it('returns 400 VALIDATION_ERROR when there is no body at all', async () => {
    const response = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${await tokenAs('admin')}`);

    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({
      code: 'VALIDATION_ERROR',
      details: { body: 'must be a JSON object' },
    });
  });
});

describe('POST /api/events with a code already in use', () => {
  it.each([
    ['the same code', 'ROCK24'],
    ['the code in another case', 'rock24'],
    ['the code with spaces around it', '  Rock24 '],
  ])('returns 409 EVENT_CODE_TAKEN for %s and stores nothing new', async (_case, code) => {
    await createEvent({ code: 'ROCK24' });

    const response = await createEventAs('admin', { ...rockNight, code });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: { code: 'EVENT_CODE_TAKEN', message: 'Event code is already in use' },
    });
    expect(await findStoredEvents()).toHaveLength(1);
  });

  // No lookup before the insert could stop this: only the unique index sees both writes.
  it('lets only one of two simultaneous creates with the same code succeed', async () => {
    const responses = await Promise.all([
      createEventAs('admin', rockNight),
      createEventAs('admin', { ...rockNight, code: 'rock24' }),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(await findStoredEvents()).toHaveLength(1);
  });
});
