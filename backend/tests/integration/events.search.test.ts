import type { Express } from 'express';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createEvent, createUser, tokenFor } from '../helpers/factories';
import { FakeClock } from '../helpers/fake-clock';
import { buildTestApp } from '../helpers/test-app';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/test-db';

const NOW = '2026-12-01T10:00:00.000Z';

let clock: FakeClock;
let app: Express;
let token: string;

// URLSearchParams encodes the values (a + becomes %2B), and a list of pairs can repeat a key.
async function search(params: Record<string, string> | [string, string][] = {}) {
  const query = new URLSearchParams(params).toString();
  return request(app).get(`/api/events/search?${query}`).set('Authorization', `Bearer ${token}`);
}

function namesOf(response: request.Response): string[] {
  return (response.body as { name: string }[]).map((event) => event.name);
}

beforeAll(connectTestDb);
beforeEach(async () => {
  clock = new FakeClock(NOW);
  app = buildTestApp(clock);
  token = tokenFor(await createUser(), clock);
});
afterEach(clearTestDb);
afterAll(closeTestDb);

describe('GET /api/events/search without filters', () => {
  it('returns 401 UNAUTHORIZED without a token', async () => {
    const response = await request(app).get('/api/events/search');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });

  // A search with no filters is the list (A-16): upcoming only, sold-out included, same order.
  it('returns the same events as GET /api/events', async () => {
    await createEvent({ name: 'Later', startsAt: new Date('2026-12-20T10:00:00.000Z') });
    await createEvent({ name: 'Past', startsAt: new Date('2026-11-20T10:00:00.000Z') });
    await createEvent({ name: 'Sold out', seatsAvailable: 0 });
    await createEvent({ name: 'Sooner', startsAt: new Date('2026-12-02T10:00:00.000Z') });

    const searched = await search();
    const listed = await request(app).get('/api/events').set('Authorization', `Bearer ${token}`);

    expect(searched.status).toBe(200);
    expect(namesOf(searched)).toEqual(['Sooner', 'Sold out', 'Later']);
    expect(searched.body).toEqual(listed.body);
  });
});
