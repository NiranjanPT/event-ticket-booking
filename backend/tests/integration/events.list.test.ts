import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createUser, tokenFor } from '../helpers/factories';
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
