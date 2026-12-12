import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import { buildTestApp } from '../helpers/test-app';

describe('unknown routes', () => {
  it.each([
    ['an unknown path', 'get', '/api/nope'],
    ['a known path with an unsupported method', 'delete', '/api/health'],
  ] as const)('returns 404 NOT_FOUND for %s', async (_case, method, path) => {
    const response = await request(buildTestApp())[method](path);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: 'NOT_FOUND', message: expect.any(String) },
    });
  });
});

describe('malformed JSON body', () => {
  it('returns 400 VALIDATION_ERROR instead of a server error (A-24)', async () => {
    const response = await request(buildTestApp())
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"tickets": 2,');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: 'VALIDATION_ERROR', message: 'Request body is not valid JSON' },
    });
  });
});

// express.json() reports these as client errors of its own, not AppErrors (A-24).
describe('request bodies the server cannot read', () => {
  let consoleError: MockInstance<typeof console.error>;

  beforeEach(() => {
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleError.mockRestore();
  });

  it('returns 413 PAYLOAD_TOO_LARGE for a body over 100 kB, and logs nothing', async () => {
    const response = await request(buildTestApp())
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ padding: 'x'.repeat(101 * 1024) }));

    expect(response.status).toBe(413);
    expect(response.body).toEqual({
      error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large' },
    });
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('returns 400 VALIDATION_ERROR for a charset it cannot decode, and logs nothing', async () => {
    const response = await request(buildTestApp())
      .post('/api/health')
      .set('Content-Type', 'application/json; charset=latin1')
      .send('{"tickets": 2}');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: 'VALIDATION_ERROR', message: 'Request body could not be read' },
    });
    expect(consoleError).not.toHaveBeenCalled();
  });
});
