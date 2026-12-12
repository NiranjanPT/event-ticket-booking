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

describe('GET /api/events/search by start date', () => {
  const DATE_RULE = 'must be an ISO-8601 date-time';

  beforeEach(async () => {
    await createEvent({ name: 'Past', startsAt: new Date('2026-11-20T10:00:00.000Z') });
    await createEvent({ name: 'Dec 5', startsAt: new Date('2026-12-05T10:00:00.000Z') });
    await createEvent({ name: 'Dec 10', startsAt: new Date('2026-12-10T10:00:00.000Z') });
    await createEvent({ name: 'Dec 15', startsAt: new Date('2026-12-15T10:00:00.000Z') });
  });

  // Both bounds are inclusive on startsAt (A-14).
  it.each<[string, Record<string, string>, string[]]>([
    ['from exactly at a start', { from: '2026-12-10T10:00:00.000Z' }, ['Dec 10', 'Dec 15']],
    ['from 1 ms after a start', { from: '2026-12-10T10:00:00.001Z' }, ['Dec 15']],
    ['to exactly at a start', { to: '2026-12-10T10:00:00.000Z' }, ['Dec 5', 'Dec 10']],
    ['to 1 ms before a start', { to: '2026-12-10T09:59:59.999Z' }, ['Dec 5']],
    [
      'from equal to to',
      { from: '2026-12-10T10:00:00.000Z', to: '2026-12-10T10:00:00.000Z' },
      ['Dec 10'],
    ],
    ['from with a time-zone offset', { from: '2026-12-10T15:30:00+05:30' }, ['Dec 10', 'Dec 15']],
    // A range reaching into the past still returns upcoming events only (A-15).
    [
      'a range that starts in the past',
      { from: '2026-11-01T00:00:00.000Z', to: '2026-12-06T00:00:00.000Z' },
      ['Dec 5'],
    ],
  ])('filters with %s', async (_case, params, expected) => {
    const response = await search(params);

    expect(response.status).toBe(200);
    expect(namesOf(response)).toEqual(expected);
  });

  it.each<[string, Record<string, string>, Record<string, string>]>([
    ['an invalid from', { from: 'tomorrow' }, { from: DATE_RULE }],
    ['a to without a time', { to: '2026-12-24' }, { to: DATE_RULE }],
    [
      'from after to',
      { from: '2026-12-10T10:00:00.001Z', to: '2026-12-10T10:00:00.000Z' },
      { from: 'must not be after to' },
    ],
  ])('returns 400 VALIDATION_ERROR for %s', async (_case, params, details) => {
    const response = await search(params);

    expect(response.status).toBe(400);
    expect(response.body.error).toEqual({
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed',
      details,
    });
  });
});

describe('GET /api/events/search by price', () => {
  const INTEGER_RULE = 'must be an integer of at least 0';
  const SAFE_RULE = `must be at most ${Number.MAX_SAFE_INTEGER}`;

  beforeEach(async () => {
    await createEvent({ name: 'Free', priceInPaise: 0 });
    await createEvent({ name: 'Mid', priceInPaise: 49900 });
    await createEvent({ name: 'Exact', priceInPaise: 100000 });
    await createEvent({ name: 'High', priceInPaise: 149900 });
  });

  // Both bounds are inclusive on priceInPaise (A-14).
  it.each<[string, Record<string, string>, string[]]>([
    ['minPrice exactly at a price', { minPrice: '49900' }, ['Mid', 'Exact', 'High']],
    ['minPrice 1 paisa above a price', { minPrice: '49901' }, ['Exact', 'High']],
    ['maxPrice exactly at a price', { maxPrice: '100000' }, ['Free', 'Mid', 'Exact']],
    ['maxPrice 1 paisa below a price', { maxPrice: '99999' }, ['Free', 'Mid']],
    ['minPrice equal to maxPrice', { minPrice: '100000', maxPrice: '100000' }, ['Exact']],
    ['minPrice 0', { minPrice: '0' }, ['Free', 'Mid', 'Exact', 'High']],
  ])('filters with %s', async (_case, params, expected) => {
    const response = await search(params);

    expect(response.status).toBe(200);
    expect(namesOf(response)).toEqual(expected);
  });

  // Digits only: anything Number() would bend into an integer is rejected (SPEC 3.1).
  it.each<[string, Record<string, string>, Record<string, string>]>([
    ['a word', { minPrice: 'abc' }, { minPrice: INTEGER_RULE }],
    ['a negative number', { minPrice: '-1' }, { minPrice: INTEGER_RULE }],
    ['a decimal', { maxPrice: '1.5' }, { maxPrice: INTEGER_RULE }],
    ['exponent notation', { maxPrice: '1e3' }, { maxPrice: INTEGER_RULE }],
    ['a leading space', { minPrice: ' 5' }, { minPrice: INTEGER_RULE }],
    ['an unsafe integer minPrice', { minPrice: '99999999999999999999' }, { minPrice: SAFE_RULE }],
    ['an unsafe integer maxPrice', { maxPrice: '99999999999999999999' }, { maxPrice: SAFE_RULE }],
    [
      'minPrice above maxPrice',
      { minPrice: '100001', maxPrice: '100000' },
      { minPrice: 'must not be more than maxPrice' },
    ],
  ])('returns 400 VALIDATION_ERROR for %s', async (_case, params, details) => {
    const response = await search(params);

    expect(response.status).toBe(400);
    expect(response.body.error).toEqual({
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed',
      details,
    });
  });
});

describe('GET /api/events/search with several filters', () => {
  // Each event except the first fails exactly one filter, so only AND returns just the first (A-14).
  it('returns only the events that match every filter', async () => {
    const match = { name: 'Rock Match', category: 'concert', priceInPaise: 49900 } as const;
    await createEvent(match);
    await createEvent({ ...match, name: 'Jazz Night' });
    await createEvent({ ...match, name: 'Rock Derby', category: 'sports' });
    await createEvent({
      ...match,
      name: 'Rock Too Late',
      startsAt: new Date('2026-12-20T10:00:00.000Z'),
    });
    await createEvent({ ...match, name: 'Rock Too Dear', priceInPaise: 200000 });

    const response = await search({
      name: 'rock',
      category: 'concert',
      from: '2026-12-02T00:00:00.000Z',
      to: '2026-12-10T00:00:00.000Z',
      minPrice: '10000',
      maxPrice: '100000',
    });

    expect(response.status).toBe(200);
    expect(namesOf(response)).toEqual(['Rock Match']);
  });
});

describe('GET /api/events/search query hygiene', () => {
  beforeEach(async () => {
    await createEvent({ name: 'Free', priceInPaise: 0 });
    await createEvent({ name: 'Paid', priceInPaise: 49900 });
    await createEvent({ name: 'Past', startsAt: new Date('2026-11-20T10:00:00.000Z') });
  });

  // HTML forms send every field, empty or not, so an empty value means "no filter" (SPEC 3.1).
  it.each(['name', 'venue', 'category', 'from', 'to', 'minPrice', 'maxPrice'])(
    'treats an empty %s as absent',
    async (param) => {
      const response = await search({ [param]: '' });

      expect(response.status).toBe(200);
      expect(namesOf(response)).toEqual(['Free', 'Paid']);
    },
  );

  it('treats a whitespace-only name as absent', async () => {
    const response = await search({ name: '   ' });

    expect(response.status).toBe(200);
    expect(namesOf(response)).toEqual(['Free', 'Paid']);
  });

  // Unlike an empty value, 0 is a real bound.
  it('treats maxPrice 0 as a bound, not as absent', async () => {
    const response = await search({ maxPrice: '0' });

    expect(response.status).toBe(200);
    expect(namesOf(response)).toEqual(['Free']);
  });

  it('ignores unknown parameters', async () => {
    const response = await search({ sponsor: 'Acme', seatsAvailable: '5' });

    expect(response.status).toBe(200);
    expect(namesOf(response)).toEqual(['Free', 'Paid']);
  });

  // Express's query parser turns a repeated key into an array.
  it.each<[string, [string, string][]]>([
    [
      'name',
      [
        ['name', 'a'],
        ['name', 'b'],
      ],
    ],
    [
      'category',
      [
        ['category', 'concert'],
        ['category', 'sports'],
      ],
    ],
    [
      'minPrice',
      [
        ['minPrice', '1'],
        ['minPrice', '2'],
      ],
    ],
  ])('returns 400 VALIDATION_ERROR when %s is given twice', async (param, pairs) => {
    const response = await search(pairs);

    expect(response.status).toBe(400);
    expect(response.body.error).toEqual({
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed',
      details: { [param]: 'must be given at most once' },
    });
  });
});
