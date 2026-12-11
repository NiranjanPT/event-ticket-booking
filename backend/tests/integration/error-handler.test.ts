import express, { type Express } from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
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

describe('errorHandler with unexpected errors', () => {
  let consoleError: MockInstance<typeof console.error>;

  beforeEach(() => {
    // Silences the expected log line and lets the tests check what was logged.
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleError.mockRestore();
  });

  it.each([
    ['a synchronous Error', new Error('db password is hunter2'), false],
    ['an async TypeError', new TypeError('db password is hunter2'), true],
  ])('returns a generic 500 INTERNAL_ERROR for %s', async (_case, error, async) => {
    const response = await request(appThatThrows(error, { async })).get('/boom');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' },
    });
    expect(response.text).not.toContain('hunter2');
    expect(response.text).not.toContain('at ');
  });

  it('logs the original error on the server', async () => {
    const error = new Error('db password is hunter2');

    await request(appThatThrows(error)).get('/boom');

    expect(consoleError).toHaveBeenCalledWith(error);
  });

  it('does not log expected AppErrors', async () => {
    await request(appThatThrows(new NotFoundError('EVENT_NOT_FOUND', 'Event not found'))).get(
      '/boom',
    );

    expect(consoleError).not.toHaveBeenCalled();
  });

  it('does not log malformed JSON bodies', async () => {
    const app = express();
    app.use(express.json());
    app.use(errorHandler);

    await request(app).post('/boom').set('Content-Type', 'application/json').send('{"tickets": 2,');

    expect(consoleError).not.toHaveBeenCalled();
  });
});
