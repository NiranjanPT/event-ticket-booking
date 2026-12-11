import jwt from 'jsonwebtoken';
import { z } from 'zod';
import type { Clock } from '../../shared/clock';
import type { TokenPayload } from './token-issuer';
import type { TokenVerifier } from './token-verifier';

// A correct signature only proves we signed it; the claims must still have the shape the app relies on.
const tokenPayloadSchema = z.object({
  sub: z.string(),
  role: z.enum(['user', 'admin']),
});

export class JwtTokenVerifier implements TokenVerifier {
  constructor(
    private readonly secret: string,
    private readonly clock: Clock,
  ) {}

  verify(token: string): TokenPayload | null {
    // Expiry is checked against the injected clock, not Date.now(), so tests control it (D5).
    const clockTimestamp = Math.floor(this.clock.now().getTime() / 1000);
    try {
      // Pinned to the one algorithm the issuer uses, so no other algorithm is ever accepted.
      const claims = jwt.verify(token, this.secret, { algorithms: ['HS256'], clockTimestamp });
      const parsed = tokenPayloadSchema.safeParse(claims);
      return parsed.success ? parsed.data : null;
    } catch {
      // Malformed, badly signed or expired: jsonwebtoken throws, and all of them mean "not trusted".
      return null;
    }
  }
}
