import jwt, { type JwtPayload } from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { MongoUserRepository } from '../../src/modules/auth/mongo-user.repository';
import { buildTestApp, TEST_JWT_SECRET } from '../helpers/test-app';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/test-db';

const app = buildTestApp();
const alice = { name: 'Alice', email: 'alice@example.com', password: 'password123' };

// Reads the raw document, so the tests see exactly what was persisted.
function findStoredUser(email: string) {
  return mongoose.connection.collection('users').findOne({ email });
}

function register(body: object) {
  return request(app).post('/api/auth/register').send(body);
}

beforeAll(connectTestDb);
afterEach(clearTestDb);
afterAll(closeTestDb);

describe('POST /api/auth/register', () => {
  it('returns 201 with the new user and no password hash', async () => {
    const response = await register(alice);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      user: {
        id: expect.stringMatching(/^[0-9a-f]{24}$/),
        name: 'Alice',
        email: 'alice@example.com',
        role: 'user',
      },
    });
  });

  it('stores a bcrypt hash, not the plain password', async () => {
    const response = await register(alice);

    expect(response.status).toBe(201);
    const stored = await findStoredUser(alice.email);
    expect(stored?.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(stored?.passwordHash).not.toBe(alice.password);
  });

  it('trims and lowercases the email before storing it', async () => {
    const response = await register({ ...alice, email: '  Alice@Example.COM  ' });

    expect(response.status).toBe(201);
    expect(response.body.user.email).toBe('alice@example.com');
    expect(await findStoredUser('alice@example.com')).not.toBeNull();
  });

  it('ignores a role field in the body and always creates a user', async () => {
    const response = await register({ ...alice, role: 'admin' });

    expect(response.status).toBe(201);
    expect(response.body.user.role).toBe('user');
    expect((await findStoredUser(alice.email))?.role).toBe('user');
  });

  it.each([
    ['an invalid email', { ...alice, email: 'not-an-email' }, { email: 'must be a valid email' }],
    [
      'a missing email',
      { name: 'Alice', password: 'password123' },
      { email: 'must be a valid email' },
    ],
    [
      'a 7-character password',
      { ...alice, password: 'short12' },
      { password: 'must be at least 8 characters' },
    ],
    [
      'a missing password',
      { name: 'Alice', email: 'alice@example.com' },
      { password: 'must be at least 8 characters' },
    ],
    [
      'a missing name',
      { email: 'alice@example.com', password: 'password123' },
      { name: 'is required' },
    ],
    ['a blank name', { ...alice, name: '   ' }, { name: 'is required' }],
  ])('returns 400 VALIDATION_ERROR for %s', async (_case, body, details) => {
    const response = await register(body);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: 'VALIDATION_ERROR', message: 'Request validation failed', details },
    });
  });

  // bcrypt ignores bytes after the 72nd, so the cap is counted in UTF-8 bytes, not characters (A-26).
  it.each([
    ['73 ASCII characters', 'a'.repeat(73)],
    ['37 two-byte characters (74 bytes)', 'é'.repeat(37)],
  ])('returns 400 VALIDATION_ERROR for a password of %s', async (_case, password) => {
    const response = await register({ ...alice, password });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual({ password: 'must be at most 72 bytes' });
  });

  it('accepts a password of exactly 72 bytes', async () => {
    const response = await register({ ...alice, password: 'é'.repeat(36) });

    expect(response.status).toBe(201);
  });

  it('returns 400 VALIDATION_ERROR when there is no body at all', async () => {
    const response = await request(app).post('/api/auth/register');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: { body: 'must be a JSON object' },
      },
    });
  });
});

describe('POST /api/auth/register with an email already in use', () => {
  function countStoredUsers() {
    return mongoose.connection.collection('users').countDocuments();
  }

  it.each([
    ['the same email', 'alice@example.com'],
    ['the same email in another case', 'ALICE@Example.com'],
  ])('returns 409 EMAIL_TAKEN for %s', async (_case, email) => {
    await register(alice);

    const response = await register({ ...alice, name: 'Another Alice', email });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: { code: 'EMAIL_TAKEN', message: 'Email is already registered' },
    });
    expect(await countStoredUsers()).toBe(1);
  });

  // Code that bypasses the API, such as the seed script, writes through the repository; the model
  // normalises the email too, so the unique index still sees one address (defence in depth).
  it.each([
    ['in another case', 'Bob@Example.com'],
    ['with surrounding spaces', '  bob@example.com  '],
  ])('returns 409 when a user written %s through the repository exists', async (_case, email) => {
    await new MongoUserRepository().create({
      name: 'Bob',
      email,
      passwordHash: 'not-a-real-hash',
      role: 'admin',
    });

    const response = await register({
      name: 'Bob',
      email: 'bob@example.com',
      password: 'password123',
    });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('lets only one of two simultaneous registrations succeed', async () => {
    const responses = await Promise.all([register(alice), register(alice)]);

    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(await countStoredUsers()).toBe(1);
  });
});

describe('POST /api/auth/login', () => {
  function login(body: object) {
    return request(app).post('/api/auth/login').send(body);
  }

  function verifyToken(token: string): JwtPayload {
    const claims = jwt.verify(token, TEST_JWT_SECRET);
    if (typeof claims === 'string') throw new Error('expected an object payload');
    return claims;
  }

  it('returns 200 with a token and the user', async () => {
    const registered = await register(alice);

    const response = await login({ email: alice.email, password: alice.password });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ token: expect.any(String), user: registered.body.user });
  });

  it('issues a token signed with the secret, carrying sub and role, valid for 1 hour', async () => {
    const registered = await register(alice);

    const response = await login({ email: alice.email, password: alice.password });

    expect(response.status).toBe(200);
    const claims = verifyToken(response.body.token);
    expect(claims).toMatchObject({ sub: registered.body.user.id, role: 'user' });
    expect(Number(claims.exp) - Number(claims.iat)).toBe(60 * 60);
  });

  it('matches the email after trimming and lowercasing it', async () => {
    await register(alice);

    const response = await login({ email: '  ALICE@Example.com ', password: alice.password });

    expect(response.status).toBe(200);
  });

  it('returns 400 VALIDATION_ERROR for a whitespace-only email', async () => {
    const response = await login({ email: '   ', password: 'password123' });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual({ email: 'must be a non-empty string' });
  });

  it('returns the same 401 INVALID_CREDENTIALS for a wrong password and an unknown email', async () => {
    await register(alice);

    const wrongPassword = await login({ email: alice.email, password: 'wrong-password' });
    const unknownEmail = await login({ email: 'nobody@example.com', password: alice.password });

    expect(wrongPassword.status).toBe(401);
    expect(wrongPassword.body).toEqual({
      error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' },
    });
    // Byte for byte, so nothing in the response reveals which of the two was wrong.
    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.text).toBe(wrongPassword.text);
  });

  it.each([
    ['a missing email', { password: 'password123' }, { email: 'must be a non-empty string' }],
    [
      'a missing password',
      { email: 'alice@example.com' },
      { password: 'must be a non-empty string' },
    ],
    [
      'an empty password',
      { email: 'alice@example.com', password: '' },
      { password: 'must be a non-empty string' },
    ],
    [
      'a non-string email',
      { email: 123, password: 'password123' },
      { email: 'must be a non-empty string' },
    ],
  ])('returns 400 VALIDATION_ERROR for %s', async (_case, body, details) => {
    await register(alice);

    const response = await login(body);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: 'VALIDATION_ERROR', message: 'Request validation failed', details },
    });
  });

  it('returns 400 VALIDATION_ERROR when there is no body at all', async () => {
    await register(alice);

    const response = await request(app).post('/api/auth/login');

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual({ body: 'must be a JSON object' });
  });
});
