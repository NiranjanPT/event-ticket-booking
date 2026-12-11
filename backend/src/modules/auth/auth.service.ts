import type { PasswordHasher } from './password-hasher';
import type { User, UserRepository } from './user.repository';

export type PublicUser = Omit<User, 'passwordHash'>;

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface AuthServiceDeps {
  users: UserRepository;
  hasher: PasswordHasher;
}

function toPublicUser({ passwordHash: _passwordHash, ...publicUser }: User): PublicUser {
  return publicUser;
}

export class AuthService {
  constructor(private readonly deps: AuthServiceDeps) {}

  async register({ name, email, password }: RegisterInput): Promise<PublicUser> {
    const passwordHash = await this.deps.hasher.hash(password);
    // Registration never accepts a role: admins come only from the seed script (D9).
    const user = await this.deps.users.create({ name, email, passwordHash, role: 'user' });
    return toPublicUser(user);
  }
}
