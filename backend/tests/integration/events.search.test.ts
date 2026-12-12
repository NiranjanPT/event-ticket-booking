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

describe.each(['name', 'venue'] as const)('GET /api/events/search by %s', (field) => {
  function valuesOf(response: request.Response): string[] {
    return (response.body as Record<string, string>[]).map((event) => event[field]);
  }

  beforeEach(async () => {
    for (const value of [
      'Rock Night',
      'ROCKY Road',
      'Jazz Evening',
      'Learn C++ (live)',
      'C (live)',
    ]) {
      await createEvent({ [field]: value });
    }
    await createEvent({ [field]: 'Rock Past', startsAt: new Date('2026-11-20T10:00:00.000Z') });
  });

  it('matches part of the text in any case, upcoming events only', async () => {
    const response = await search({ [field]: 'rOcK' });

    expect(response.status).toBe(200);
    expect(valuesOf(response)).toEqual(['Rock Night', 'ROCKY Road']);
  });

  it('trims the term before matching', async () => {
    const response = await search({ [field]: '  jazz ' });

    expect(valuesOf(response)).toEqual(['Jazz Evening']);
  });

  // Metacharacters are escaped (A-14), so the term is matched as plain text.
  it('matches "C++ (live)" literally', async () => {
    const response = await search({ [field]: 'c++ (LIVE)' });

    expect(valuesOf(response)).toEqual(['Learn C++ (live)']);
  });

  it('treats a dot as a dot, not as any character', async () => {
    const response = await search({ [field]: '.' });

    expect(response.status).toBe(200);
    expect(valuesOf(response)).toEqual([]);
  });

  it('accepts a term of 100 characters', async () => {
    const response = await search({ [field]: 'a'.repeat(100) });

    expect(response.status).toBe(200);
  });

  it('returns 400 VALIDATION_ERROR for a term longer than 100 characters', async () => {
    const response = await search({ [field]: 'a'.repeat(101) });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: { [field]: 'must be at most 100 characters' },
      },
    });
  });
});

describe('GET /api/events/search by category', () => {
  it('matches the category exactly', async () => {
    await createEvent({ name: 'Rock Night', category: 'concert' });
    await createEvent({ name: 'Dev Summit', category: 'conference' });
    await createEvent({ name: 'Derby', category: 'sports' });

    const response = await search({ category: 'concert' });

    expect(response.status).toBe(200);
    expect(namesOf(response)).toEqual(['Rock Night']);
  });

  it('returns 400 VALIDATION_ERROR for an unknown category', async () => {
    const response = await search({ category: 'opera' });

    expect(response.status).toBe(400);
    expect(response.body.error).toEqual({
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed',
      details: { category: 'must be one of concert, conference, sports, theatre' },
    });
  });
});
