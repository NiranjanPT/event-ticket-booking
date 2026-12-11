import { beforeEach, describe, expect, it } from 'vitest';
import { AuthService } from '../../src/modules/auth/auth.service';
import type { PasswordHasher } from '../../src/modules/auth/password-hasher';
import type { NewUser, User, UserRepository } from '../../src/modules/auth/user.repository';

class InMemoryUserRepository implements UserRepository {
  readonly saved: User[] = [];

  async create(newUser: NewUser): Promise<User> {
    const user = { id: String(this.saved.length + 1), ...newUser };
    this.saved.push(user);
    return user;
  }
}

// A readable stand-in for bcrypt, so the tests can see exactly what was stored.
class FakePasswordHasher implements PasswordHasher {
  async hash(password: string): Promise<string> {
    return `hashed:${password}`;
  }
}

const alice = { name: 'Alice', email: 'alice@example.com', password: 'password123' };

describe('AuthService.register', () => {
  let users: InMemoryUserRepository;
  let service: AuthService;

  beforeEach(() => {
    users = new InMemoryUserRepository();
    service = new AuthService({ users, hasher: new FakePasswordHasher() });
  });

  it('stores the hashed password, not the plain one', async () => {
    await service.register(alice);

    expect(users.saved[0]?.passwordHash).toBe('hashed:password123');
  });

  it('creates every account with role user', async () => {
    await service.register(alice);

    expect(users.saved[0]?.role).toBe('user');
  });

  it('returns the new user without the password hash', async () => {
    const user = await service.register(alice);

    expect(user).toEqual({ id: '1', name: 'Alice', email: 'alice@example.com', role: 'user' });
  });
});
