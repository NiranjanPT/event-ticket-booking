import type { RequestHandler } from 'express';
import { ForbiddenError, UnauthorizedError } from '../../shared/errors';
import type { TokenVerifier } from './token-verifier';
import type { Role } from './user.repository';

// What routes behind authenticate know about the caller: taken from the token, no database lookup (SPEC A-27).
export interface AuthUser {
  id: string;
  role: Role;
}

// The scheme name is case-insensitive (RFC 7235); exactly one token must follow it.
const BEARER_HEADER = /^Bearer +(\S+)$/i;

// One message for every reason, so the response doesn't tell an attacker which check failed.
function authenticationRequired(): UnauthorizedError {
  return new UnauthorizedError('UNAUTHORIZED', 'Authentication required');
}

export function createAuthenticate(verifier: TokenVerifier): RequestHandler {
  return (req, _res, next) => {
    const token = BEARER_HEADER.exec(req.headers.authorization ?? '')?.[1];
    const payload = token ? verifier.verify(token) : null;
    if (!payload) {
      throw authenticationRequired();
    }
    req.user = { id: payload.sub, role: payload.role };
    next();
  };
}

// Mounted after authenticate. Without a caller it answers 401, not 403, so a route that forgot
// authenticate fails closed instead of treating an anonymous caller as a known non-admin.
export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (!req.user) {
    throw authenticationRequired();
  }
  if (req.user.role !== 'admin') {
    throw new ForbiddenError('FORBIDDEN', 'Admin access required');
  }
  next();
};
