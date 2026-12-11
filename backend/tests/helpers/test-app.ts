import type { Express } from 'express';
import { createApp } from '../../src/app';

export const TEST_CORS_ORIGIN = 'http://allowed.example';
export const TEST_JWT_SECRET = 'test-only-secret-that-is-at-least-32-chars';
export const TEST_JWT_EXPIRES_IN = '1h';
// bcrypt's minimum cost: hashing stays real but takes milliseconds instead of ~100 ms per password.
export const TEST_BCRYPT_COST = 4;

// Every test builds the app here, so new createApp options only change this one place.
export function buildTestApp(): Express {
  return createApp({
    corsOrigin: TEST_CORS_ORIGIN,
    jwtSecret: TEST_JWT_SECRET,
    jwtExpiresIn: TEST_JWT_EXPIRES_IN,
    bcryptCost: TEST_BCRYPT_COST,
  });
}
