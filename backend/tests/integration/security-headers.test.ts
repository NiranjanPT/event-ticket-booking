import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildTestApp, TEST_CORS_ORIGIN } from '../helpers/test-app';

describe('CORS', () => {
  it('allows the configured origin', async () => {
    const response = await request(buildTestApp())
      .get('/api/health')
      .set('Origin', TEST_CORS_ORIGIN);

    expect(response.headers['access-control-allow-origin']).toBe(TEST_CORS_ORIGIN);
  });

  it('does not allow any other origin', async () => {
    const response = await request(buildTestApp())
      .get('/api/health')
      .set('Origin', 'http://evil.example');

    expect(response.headers).not.toHaveProperty('access-control-allow-origin');
  });
});

describe('security headers', () => {
  it('sets X-Content-Type-Options: nosniff', async () => {
    const response = await request(buildTestApp()).get('/api/health');

    expect(response.headers['x-content-type-options']).toBe('nosniff');
  });

  it('does not reveal the framework through X-Powered-By', async () => {
    const response = await request(buildTestApp()).get('/api/health');

    expect(response.headers).not.toHaveProperty('x-powered-by');
  });
});
