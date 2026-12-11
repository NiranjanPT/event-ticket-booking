import type { Role } from './user.repository';

// The JWT claims from SPEC section 1: the user id as `sub`, plus the role for admin checks.
export interface TokenPayload {
  sub: string;
  role: Role;
}

export interface TokenIssuer {
  issue(payload: TokenPayload): string;
}
