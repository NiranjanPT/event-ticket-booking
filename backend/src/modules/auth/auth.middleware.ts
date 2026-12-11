import type { RequestHandler } from 'express';
import type { TokenVerifier } from './token-verifier';
import type { Role } from './user.repository';

// What routes behind authenticate know about the caller: taken from the token, no database lookup (SPEC A-27).
export interface AuthUser {
  id: string;
  role: Role;
}

export function createAuthenticate(verifier: TokenVerifier): RequestHandler {
  return (req, _res, next) => {
    const token = req.headers.authorization?.split(' ')[1] ?? '';
    const payload = verifier.verify(token);
    req.user = { id: payload.sub, role: payload.role };
    next();
  };
}
