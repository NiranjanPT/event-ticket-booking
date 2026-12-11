import request from 'supertest';
import { describe, expect, it } from 'vitest';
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
