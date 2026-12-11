import jwt from 'jsonwebtoken';
import type { Clock } from '../../shared/clock';
import type { TokenPayload } from './token-issuer';
import type { TokenVerifier } from './token-verifier';

export class JwtTokenVerifier implements TokenVerifier {
  constructor(
    private readonly secret: string,
    private readonly clock: Clock,
  ) {}

  verify(token: string): TokenPayload {
    // Expiry is checked against the injected clock, not Date.now(), so tests control it (D5).
    const clockTimestamp = Math.floor(this.clock.now().getTime() / 1000);
    // Not yet checked: the claims are trusted to match TokenPayload.
    return jwt.verify(token, this.secret, { clockTimestamp }) as TokenPayload;
  }
}
