import type { TokenPayload } from './token-issuer';

// The middleware depends on this interface only; the jsonwebtoken adapter is wired in container.ts (D5, D18).
export interface TokenVerifier {
  verify(token: string): TokenPayload;
}
