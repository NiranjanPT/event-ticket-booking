import jwt, { type SignOptions } from 'jsonwebtoken';
import type { TokenIssuer, TokenPayload } from './token-issuer';

export class JwtTokenIssuer implements TokenIssuer {
  constructor(
    private readonly secret: string,
    private readonly expiresIn: string,
  ) {}

  issue(payload: TokenPayload): string {
    // env.ts has already checked the format ("1h", "30m"); jsonwebtoken types it as ms's StringValue.
    const expiresIn = this.expiresIn as SignOptions['expiresIn'];
    return jwt.sign(payload, this.secret, { expiresIn });
  }
}
