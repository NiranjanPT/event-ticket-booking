import express, { type Express } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  type AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '../../src/shared/errors';
import { errorHandler } from '../../src/shared/middleware/error-handler';

// A bare app with test-only routes, so production code never carries routes that exist just to throw.
function appThatThrows(error: unknown, { async = false } = {}): Express {
  const app = express();
  app.get('/boom', async () => {
    if (async) await Promise.resolve();
    throw error;
  });
  app.use(errorHandler);
  return app;
}

describe('errorHandler with AppError subclasses', () => {
  it.each<[string, AppError, number]>([
    [
      'ValidationError',
      new ValidationError('VALIDATION_ERROR', 'Request validation failed', {
        startsAt: 'must be in the future',
      }),
      400,
    ],
    ['UnauthorizedError', new UnauthorizedError('UNAUTHORIZED', 'Authentication required'), 401],
    ['ForbiddenError', new ForbiddenError('FORBIDDEN', 'Admin access required'), 403],
    ['NotFoundError', new NotFoundError('EVENT_NOT_FOUND', 'Event not found'), 404],
    ['ConflictError', new ConflictError('EVENT_CODE_TAKEN', 'Event code is already in use'), 409],
  ])('maps %s to its status, code, message and details', async (_name, error, status) => {
    const response = await request(appThatThrows(error)).get('/boom');

    expect(response.status).toBe(status);
    expect(response.body).toEqual({
      error: {
        code: error.code,
        message: error.message,
        ...(error.details && { details: error.details }),
      },
    });
  });

  it('omits details when the error has none', async () => {
    const response = await request(
      appThatThrows(new NotFoundError('EVENT_NOT_FOUND', 'Event not found')),
    ).get('/boom');

    expect(response.body.error).not.toHaveProperty('details');
  });

  it('handles an AppError rejected by an async handler', async () => {
    const error = new ConflictError('NOT_ENOUGH_SEATS', 'Not enough seats available');

    const response = await request(appThatThrows(error, { async: true })).get('/boom');

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: { code: 'NOT_ENOUGH_SEATS', message: 'Not enough seats available' },
    });
  });
});
