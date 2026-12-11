import express, { type Express } from 'express';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAuthenticate } from '../../src/modules/auth/auth.middleware';
import { JwtTokenVerifier } from '../../src/modules/auth/jwt-token-verifier';
import { errorHandler } from '../../src/shared/middleware/error-handler';
import { createUser, tokenFor } from '../helpers/factories';
import { FakeClock } from '../helpers/fake-clock';
import { TEST_JWT_SECRET } from '../helpers/test-app';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/test-db';

// Every token in this file is issued at this instant; the verifier's clock moves relative to it.
const ISSUED_AT = '2026-12-01T10:00:00.000Z';

// A bare app with test-only routes, so src/ carries no routes that exist just for tests.
function buildProtectedApp(clock: FakeClock): Express {
  const authenticate = createAuthenticate(new JwtTokenVerifier(TEST_JWT_SECRET, clock));
  const app = express();
  app.get('/me', authenticate, (req, res) => {
    res.json({ user: req.user });
  });
  app.use(errorHandler);
  return app;
}

let clock: FakeClock;

beforeAll(connectTestDb);
beforeEach(() => {
  clock = new FakeClock(ISSUED_AT);
});
afterEach(clearTestDb);
afterAll(closeTestDb);

describe('authenticate with a valid token', () => {
  it.each(['Bearer', 'bearer', 'BEARER'])(
    'accepts the %s scheme and sets req.user to the id and role',
    async (scheme) => {
      const user = await createUser();
      const token = tokenFor(user, new FakeClock(ISSUED_AT));

      const response = await request(buildProtectedApp(clock))
        .get('/me')
        .set('Authorization', `${scheme} ${token}`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ user: { id: user.id, role: 'user' } });
    },
  );

  it('still accepts a token one second before it expires', async () => {
    const admin = await createUser({ role: 'admin' });
    const token = tokenFor(admin, new FakeClock(ISSUED_AT));
    clock.set('2026-12-01T10:59:59.000Z');

    const response = await request(buildProtectedApp(clock))
      .get('/me')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ user: { id: admin.id, role: 'admin' } });
  });
});
