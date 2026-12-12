import type { Express } from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Role } from '../../src/modules/auth/user.repository';
import { createUser, tokenFor } from '../helpers/factories';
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
