import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createEvent, createUser, tokenFor } from '../helpers/factories';
import { FakeClock } from '../helpers/fake-clock';
import { buildTestApp } from '../helpers/test-app';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/test-db';

// One clock for the app and the tokens, so "now" is the same for token expiry and "upcoming".
let clock: FakeClock;

beforeAll(connectTestDb);
beforeEach(() => {
  clock = new FakeClock('2026-12-01T10:00:00.000Z');
});
afterEach(clearTestDb);
afterAll(closeTestDb);

describe('GET /api/events authentication', () => {
  it('returns 401 UNAUTHORIZED without a token', async () => {
    const response = await request(buildTestApp(clock)).get('/api/events');

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    });
  });

  // On real time this token (issued on 2026-12-01) would be long expired, so a 200 proves the
  // app verifies tokens against the clock it was given.
  it('returns 200 with an empty list for a signed-in user when there are no events', async () => {
    const user = await createUser();

    const response = await request(buildTestApp(clock))
      .get('/api/events')
      .set('Authorization', `Bearer ${tokenFor(user, clock)}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual([]);
  });
});

describe('GET /api/events contents', () => {
  async function listEvents() {
    const user = await createUser();
    return request(buildTestApp(clock))
      .get('/api/events')
      .set('Authorization', `Bearer ${tokenFor(user, clock)}`);
  }

  function codesOf(body: Array<{ code: string }>): string[] {
    return body.map((event) => event.code);
  }

  // An event starting exactly now has already started (SPEC section 1), so only FUTURE is listed.
  it('returns only events that start after now, in the Event shape', async () => {
    await createEvent({ code: 'PAST', startsAt: new Date('2026-11-30T10:00:00.000Z') });
    await createEvent({ code: 'NOW', startsAt: new Date('2026-12-01T10:00:00.000Z') });
    const future = await createEvent({
      code: 'FUTURE',
      name: 'Jazz Evening',
      venue: 'Blue Frog, Pune',
      category: 'theatre',
      startsAt: new Date('2026-12-01T10:00:00.001Z'),
      priceInPaise: 79900,
      seatsAvailable: 40,
    });

    const response = await listEvents();

    expect(response.status).toBe(200);
    expect(response.body).toEqual([
      {
        id: future.id,
        code: 'FUTURE',
        name: 'Jazz Evening',
        venue: 'Blue Frog, Pune',
        category: 'theatre',
        startsAt: '2026-12-01T10:00:00.001Z',
        priceInPaise: 79900,
        seatsAvailable: 40,
        createdAt: future.createdAt.toISOString(),
        updatedAt: future.updatedAt.toISOString(),
      },
    ]);
  });

  it('includes sold-out events (A-17)', async () => {
    await createEvent({ code: 'SOLDOUT', seatsAvailable: 0 });

    const response = await listEvents();

    expect(response.status).toBe(200);
    expect(codesOf(response.body)).toEqual(['SOLDOUT']);
  });

  it('sorts the events by startsAt, earliest first', async () => {
    await createEvent({ code: 'LATER', startsAt: new Date('2026-12-20T10:00:00.000Z') });
    await createEvent({ code: 'SOONER', startsAt: new Date('2026-12-05T10:00:00.000Z') });
    await createEvent({ code: 'MIDDLE', startsAt: new Date('2026-12-10T10:00:00.000Z') });

    const response = await listEvents();

    expect(codesOf(response.body)).toEqual(['SOONER', 'MIDDLE', 'LATER']);
  });

  // Inserted in reverse id order, so insertion order alone would list them the wrong way round (A-28).
  it('orders events with the same startsAt by id', async () => {
    const startsAt = new Date('2026-12-05T10:00:00.000Z');
    await createEvent({ code: 'SECOND', startsAt, id: '000000000000000000000002' });
    await createEvent({ code: 'FIRST', startsAt, id: '000000000000000000000001' });

    const response = await listEvents();

    expect(codesOf(response.body)).toEqual(['FIRST', 'SECOND']);
  });
});
