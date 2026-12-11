import bcrypt from 'bcryptjs';
import type { PasswordHasher } from './password-hasher';

export const DEFAULT_BCRYPT_COST = 10;

// The cost is injected so tests can use a low one and keep the suite fast; production uses the default.
export class BcryptPasswordHasher implements PasswordHasher {
  constructor(private readonly cost: number = DEFAULT_BCRYPT_COST) {}

  hash(password: string): Promise<string> {
    return bcrypt.hash(password, this.cost);
  }

  verify(password: string, passwordHash: string): Promise<boolean> {
    return bcrypt.compare(password, passwordHash);
  }
}
