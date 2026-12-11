import jwt, { type SignOptions } from 'jsonwebtoken';
import type { Clock } from '../../shared/clock';
import type { TokenIssuer, TokenPayload } from './token-issuer';

export class JwtTokenIssuer implements TokenIssuer {
  constructor(
    private readonly secret: string,
    private readonly expiresIn: string,
    private readonly clock: Clock,
  ) {}

  issue(payload: TokenPayload): string {
    // env.ts has already checked the format ("1h", "30m"); jsonwebtoken types it as ms's StringValue.
    const expiresIn = this.expiresIn as SignOptions['expiresIn'];
    // jsonwebtoken would read Date.now(); an explicit iat makes it compute exp from the injected clock,
    // the same clock the verifier checks expiry against (D5).
    const iat = Math.floor(this.clock.now().getTime() / 1000);
    return jwt.sign({ ...payload, iat }, this.secret, { expiresIn });
  }
}
