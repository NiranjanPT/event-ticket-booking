import type { Express } from 'express';
import { createApp } from '../../src/app';

export const TEST_CORS_ORIGIN = 'http://allowed.example';

// Every test builds the app here, so new createApp options only change this one place.
export function buildTestApp(): Express {
  return createApp({ corsOrigin: TEST_CORS_ORIGIN });
}
