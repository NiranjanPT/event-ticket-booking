import type { RequestHandler } from 'express';
import { UnauthorizedError } from '../../shared/errors';
import type { TokenVerifier } from './token-verifier';
import type { Role } from './user.repository';

// What routes behind authenticate know about the caller: taken from the token, no database lookup (SPEC A-27).
export interface AuthUser {
  id: string;
  role: Role;
}

// The scheme name is case-insensitive (RFC 7235); exactly one token must follow it.
const BEARER_HEADER = /^Bearer +(\S+)$/i;

export function createAuthenticate(verifier: TokenVerifier): RequestHandler {
  return (req, _res, next) => {
    const token = BEARER_HEADER.exec(req.headers.authorization ?? '')?.[1];
    const payload = token ? verifier.verify(token) : null;
    if (!payload) {
      // One message for every reason, so the response doesn't tell an attacker which check failed.
      throw new UnauthorizedError('UNAUTHORIZED', 'Authentication required');
    }
    req.user = { id: payload.sub, role: payload.role };
    next();
  };
}
