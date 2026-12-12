import express, { type Express } from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  authenticatedUser,
  createAuthenticate,
  requireAdmin,
} from '../../src/modules/auth/auth.middleware';
import { JwtTokenVerifier } from '../../src/modules/auth/jwt-token-verifier';
import { errorHandler } from '../../src/shared/middleware/error-handler';
import { createUser, tokenFor } from '../helpers/factories';
import { FakeClock } from '../helpers/fake-clock';
import { TEST_JWT_SECRET } from '../helpers/test-app';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/test-db';

// Every token in this file is issued at this instant; the verifier's clock moves relative to it.
const ISSUED_AT = '2026-12-01T10:00:00.000Z';
const ISSUED_AT_SECONDS = Date.parse(ISSUED_AT) / 1000;
const UNAUTHORIZED_BODY = {
  error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
};

// Signs claims directly, for tokens the production issuer would never produce.
function sign(
  claims: object,
  {
    secret = TEST_JWT_SECRET,
    algorithm = 'HS256',
  }: { secret?: string; algorithm?: jwt.Algorithm } = {},
): string {
  return jwt.sign({ iat: ISSUED_AT_SECONDS, ...claims }, secret, { algorithm, expiresIn: '1h' });
}

// Built by hand: an "alg: none" token has an empty signature, which anyone can forge.
function unsignedToken(claims: object): string {
  const encode = (part: object) => Buffer.from(JSON.stringify(part)).toString('base64url');
  const payload = { iat: ISSUED_AT_SECONDS, exp: ISSUED_AT_SECONDS + 3600, ...claims };
  return `${encode({ alg: 'none', typ: 'JWT' })}.${encode(payload)}.`;
}

interface RejectedCase {
  name: string;
  // Builds the Authorization header from a token our issuer would accept; undefined sends none.
  authorization: (validToken: string, userId: string) => string | undefined;
  // Where the verifier's clock stands; the token is always issued at ISSUED_AT.
  clockAt?: string;
}

const rejectedCases: RejectedCase[] = [
  { name: 'no Authorization header', authorization: () => undefined },
  { name: 'the Basic scheme', authorization: (token) => `Basic ${token}` },
  { name: 'Bearer without a token', authorization: () => 'Bearer' },
  { name: 'an extra part after the token', authorization: (token) => `Bearer ${token} extra` },
  { name: 'a malformed token', authorization: () => 'Bearer not-a-jwt' },
  {
    name: 'a token signed with another secret',
    authorization: (_token, sub) =>
      `Bearer ${sign({ sub, role: 'user' }, { secret: 'another-secret-that-is-at-least-32-chars' })}`,
  },
  {
    name: 'a token signed with HS512 and our secret',
    authorization: (_token, sub) => `Bearer ${sign({ sub, role: 'user' }, { algorithm: 'HS512' })}`,
  },
  {
    name: 'an unsigned token (alg none)',
    authorization: (_token, sub) => `Bearer ${unsignedToken({ sub, role: 'admin' })}`,
  },
  {
    name: 'a token at its exact expiry time',
    authorization: (token) => `Bearer ${token}`,
    clockAt: '2026-12-01T11:00:00.000Z',
  },
  {
    name: 'a token that expired an hour ago',
    authorization: (token) => `Bearer ${token}`,
    clockAt: '2026-12-01T12:00:00.000Z',
  },
  {
    name: 'a signed token without a role',
    authorization: (_token, sub) => `Bearer ${sign({ sub })}`,
  },
  {
    name: 'a signed token without a subject',
    authorization: () => `Bearer ${sign({ role: 'user' })}`,
  },
  {
    name: 'a signed token whose role is neither user nor admin',
    authorization: (_token, sub) => `Bearer ${sign({ sub, role: 'superuser' })}`,
  },
  // Routes put sub into user-id filters, where anything but an ObjectId would crash with a 500.
  {
    name: 'a signed token whose subject is not a user id',
    authorization: () => `Bearer ${sign({ sub: 'not-a-user-id', role: 'user' })}`,
  },
];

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

// Separate from buildProtectedApp so a broken requireAdmin can't affect the authenticate tests.
function buildAdminApp(clock: FakeClock): Express {
  const authenticate = createAuthenticate(new JwtTokenVerifier(TEST_JWT_SECRET, clock));
  const app = express();
  app.get('/admin', authenticate, requireAdmin, (_req, res) => {
    res.json({ ok: true });
  });
  // requireAdmin alone: a route wired without authenticate must still not let anyone through.
  app.get('/admin-unguarded', requireAdmin, (_req, res) => {
    res.json({ ok: true });
  });
  app.use(errorHandler);
  return app;
}

// Handlers read the caller through authenticatedUser instead of the optional req.user.
function buildCallerApp(clock: FakeClock): Express {
  const authenticate = createAuthenticate(new JwtTokenVerifier(TEST_JWT_SECRET, clock));
  const app = express();
  app.get('/caller', authenticate, (req, res) => {
    res.json({ user: authenticatedUser(req) });
  });
  // Wired without authenticate by mistake: the handler must fail closed, not run without a caller.
  app.get('/caller-unguarded', (req, res) => {
    res.json({ user: authenticatedUser(req) });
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

describe('authenticate rejects', () => {
  it.each(rejectedCases)('$name with 401 UNAUTHORIZED', async ({ authorization, clockAt }) => {
    const user = await createUser();
    const header = authorization(tokenFor(user, new FakeClock(ISSUED_AT)), user.id);
    if (clockAt) clock.set(clockAt);

    const pending = request(buildProtectedApp(clock)).get('/me');
    const response = await (header === undefined ? pending : pending.set('Authorization', header));

    expect(response.status).toBe(401);
    expect(response.body).toEqual(UNAUTHORIZED_BODY);
  });
});

describe('requireAdmin', () => {
  it('lets an admin through', async () => {
    const admin = await createUser({ role: 'admin' });

    const response = await request(buildAdminApp(clock))
      .get('/admin')
      .set('Authorization', `Bearer ${tokenFor(admin, new FakeClock(ISSUED_AT))}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true });
  });

  it('returns 403 FORBIDDEN for a user', async () => {
    const user = await createUser({ role: 'user' });

    const response = await request(buildAdminApp(clock))
      .get('/admin')
      .set('Authorization', `Bearer ${tokenFor(user, new FakeClock(ISSUED_AT))}`);

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      error: { code: 'FORBIDDEN', message: 'Admin access required' },
    });
  });

  it('returns 401 before checking the role when there is no token', async () => {
    const response = await request(buildAdminApp(clock)).get('/admin');

    expect(response.status).toBe(401);
    expect(response.body).toEqual(UNAUTHORIZED_BODY);
  });

  it('returns 401 when mounted without authenticate, as no caller is known', async () => {
    const admin = await createUser({ role: 'admin' });

    const response = await request(buildAdminApp(clock))
      .get('/admin-unguarded')
      .set('Authorization', `Bearer ${tokenFor(admin, new FakeClock(ISSUED_AT))}`);

    expect(response.status).toBe(401);
    expect(response.body).toEqual(UNAUTHORIZED_BODY);
  });
});

describe('authenticatedUser', () => {
  it('returns the caller set by authenticate', async () => {
    const user = await createUser();

    const response = await request(buildCallerApp(clock))
      .get('/caller')
      .set('Authorization', `Bearer ${tokenFor(user, new FakeClock(ISSUED_AT))}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ user: { id: user.id, role: 'user' } });
  });

  it('returns 401 when the route has no authenticate, as no caller is known', async () => {
    const response = await request(buildCallerApp(clock)).get('/caller-unguarded');

    expect(response.status).toBe(401);
    expect(response.body).toEqual(UNAUTHORIZED_BODY);
  });
});
