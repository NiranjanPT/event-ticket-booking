import type { TokenPayload } from './token-issuer';

// The middleware depends on this interface only; the jsonwebtoken adapter is wired in container.ts (D5, D18).
export interface TokenVerifier {
  // null for any token that can't be trusted. Callers don't need the reason: every case is one 401.
  verify(token: string): TokenPayload | null;
}
