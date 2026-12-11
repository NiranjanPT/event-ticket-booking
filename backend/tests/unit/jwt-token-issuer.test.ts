import jwt, { type JwtPayload } from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';
import { JwtTokenIssuer } from '../../src/modules/auth/jwt-token-issuer';
import { FakeClock } from '../helpers/fake-clock';
import { TEST_JWT_SECRET } from '../helpers/test-app';

describe('JwtTokenIssuer', () => {
  it('takes the issue time from the injected clock, so expiry follows the same clock', () => {
    const clock = new FakeClock('2026-12-01T10:00:00.000Z');
    const issuer = new JwtTokenIssuer(TEST_JWT_SECRET, '1h', clock);

    const token = issuer.issue({ sub: 'user-1', role: 'user' });

    const claims = jwt.verify(token, TEST_JWT_SECRET, { ignoreExpiration: true }) as JwtPayload;
    const clockSeconds = Date.parse('2026-12-01T10:00:00.000Z') / 1000;
    expect(claims.iat).toBe(clockSeconds);
    expect(claims.exp).toBe(clockSeconds + 3600);
  });
});
