import type { Express } from 'express';
import { createApp } from '../../src/app';

// Every test builds the app here, so new createApp options only change this one place.
export function buildTestApp(): Express {
  return createApp();
}
