import { UnauthorizedError } from '../../shared/errors';
import type { PasswordHasher } from './password-hasher';
import type { TokenIssuer } from './token-issuer';
import type { User, UserRepository } from './user.repository';

export type PublicUser = Omit<User, 'passwordHash'>;

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface LoginResult {
  token: string;
  user: PublicUser;
}

export interface AuthServiceDeps {
  users: UserRepository;
  hasher: PasswordHasher;
  tokens: TokenIssuer;
}

function toPublicUser({ passwordHash: _passwordHash, ...publicUser }: User): PublicUser {
  return publicUser;
}

// Hashed only to have something to compare against; no account ever has this password.
const DUMMY_PASSWORD = 'no-account-has-this-password';

export class AuthService {
  // Made once, by the same hasher and so at the same cost as real hashes (A-31).
  private dummyHash?: Promise<string>;

  constructor(private readonly deps: AuthServiceDeps) {}

  async register({ name, email, password }: RegisterInput): Promise<PublicUser> {
    const passwordHash = await this.deps.hasher.hash(password);
    // Registration never accepts a role: admins come only from the seed script (D9).
    const user = await this.deps.users.create({ name, email, passwordHash, role: 'user' });
    return toPublicUser(user);
  }

  async login({ email, password }: LoginInput): Promise<LoginResult> {
    const user = await this.deps.users.findByEmail(email);
    // An unknown email is still compared, against the dummy hash, so it takes as long as a wrong
    // password (A-31); the user check keeps a lucky match on the dummy from logging anyone in.
    const passwordHash = user?.passwordHash ?? (await this.getDummyHash());
    const passwordMatches = await this.deps.hasher.verify(password, passwordHash);
    // Unknown email and wrong password give the same error, so login can't be used to probe for accounts.
    if (!user || !passwordMatches) {
      throw new UnauthorizedError('INVALID_CREDENTIALS', 'Invalid email or password');
    }
    const token = this.deps.tokens.issue({ sub: user.id, role: user.role });
    return { token, user: toPublicUser(user) };
  }

  private getDummyHash(): Promise<string> {
    this.dummyHash ??= this.deps.hasher.hash(DUMMY_PASSWORD);
    return this.dummyHash;
  }
}
