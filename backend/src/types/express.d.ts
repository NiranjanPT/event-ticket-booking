import type { AuthUser } from '../modules/auth/auth.middleware';

declare global {
  namespace Express {
    interface Request {
      // Set by authenticate; undefined on routes that don't use it.
      user?: AuthUser;
    }
  }
}
