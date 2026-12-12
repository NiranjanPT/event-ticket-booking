import { beforeEach, describe, expect, it } from 'vitest';
import { AuthService } from '../../src/modules/auth/auth.service';
import type { PasswordHasher } from '../../src/modules/auth/password-hasher';
import type { TokenIssuer, TokenPayload } from '../../src/modules/auth/token-issuer';
import type { NewUser, User, UserRepository } from '../../src/modules/auth/user.repository';
import { UnauthorizedError } from '../../src/shared/errors';

class InMemoryUserRepository implements UserRepository {
  readonly saved: User[] = [];

  async create(newUser: NewUser): Promise<User> {
    const user = { id: String(this.saved.length + 1), ...newUser };
    this.saved.push(user);
    return user;
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.saved.find((user) => user.email === email) ?? null;
  }
}

// A readable stand-in for bcrypt, so the tests can see exactly what was stored.
class FakePasswordHasher implements PasswordHasher {
  async hash(password: string): Promise<string> {
    return `hashed:${password}`;
  }

  async verify(password: string, passwordHash: string): Promise<boolean> {
    return passwordHash === `hashed:${password}`;
  }
}

// Records what would have been signed, so tests can check the claims without a real JWT.
class FakeTokenIssuer implements TokenIssuer {
  readonly issued: TokenPayload[] = [];

  issue(payload: TokenPayload): string {
    this.issued.push(payload);
    return `token-for-${payload.sub}`;
  }
}

const alice = { name: 'Alice', email: 'alice@example.com', password: 'password123' };

describe('AuthService.register', () => {
  let users: InMemoryUserRepository;
  let service: AuthService;

  beforeEach(() => {
    users = new InMemoryUserRepository();
    service = new AuthService({
      users,
      hasher: new FakePasswordHasher(),
      tokens: new FakeTokenIssuer(),
    });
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

describe('AuthService.login', () => {
  let tokens: FakeTokenIssuer;
  let service: AuthService;

  beforeEach(async () => {
    const users = new InMemoryUserRepository();
    tokens = new FakeTokenIssuer();
    service = new AuthService({ users, hasher: new FakePasswordHasher(), tokens });
    // An admin, so the tests show the stored role reaches the token unchanged.
    await users.create({
      name: 'Ada',
      email: 'ada@example.com',
      passwordHash: 'hashed:correct-horse',
      role: 'admin',
    });
  });

  it('returns a token and the user without the password hash', async () => {
    const result = await service.login({ email: 'ada@example.com', password: 'correct-horse' });

    expect(result).toEqual({
      token: 'token-for-1',
      user: { id: '1', name: 'Ada', email: 'ada@example.com', role: 'admin' },
    });
  });

  it("issues the token for the user's id and role", async () => {
    await service.login({ email: 'ada@example.com', password: 'correct-horse' });

    expect(tokens.issued).toEqual([{ sub: '1', role: 'admin' }]);
  });

  // One message for both, so the response never reveals whether an email is registered.
  it.each([
    ['a wrong password', { email: 'ada@example.com', password: 'wrong-password' }],
    ['an unknown email', { email: 'nobody@example.com', password: 'correct-horse' }],
  ])('rejects %s with the same INVALID_CREDENTIALS error', async (_case, credentials) => {
    const error = await service.login(credentials).catch((rejection: unknown) => rejection);

    expect(error).toBeInstanceOf(UnauthorizedError);
    expect(error).toMatchObject({
      code: 'INVALID_CREDENTIALS',
      message: 'Invalid email or password',
    });
    expect(tokens.issued).toEqual([]);
  });
});

// Records every call, so a test can prove the bcrypt work happens without measuring time.
class RecordingPasswordHasher extends FakePasswordHasher {
  readonly hashed: string[] = [];
  readonly verified: { password: string; passwordHash: string }[] = [];

  constructor(private readonly verifyAnswer?: boolean) {
    super();
  }

  override async hash(password: string): Promise<string> {
    const passwordHash = await super.hash(password);
    this.hashed.push(passwordHash);
    return passwordHash;
  }

  override async verify(password: string, passwordHash: string): Promise<boolean> {
    this.verified.push({ password, passwordHash });
    return this.verifyAnswer ?? super.verify(password, passwordHash);
  }
}

// A-31: an unknown email costs the same bcrypt comparison as a wrong password, so response
// times don't reveal which emails have accounts.
describe('AuthService.login with an unknown email', () => {
  const unknown = { email: 'nobody@example.com', password: 'any-password' };

  function serviceWith(hasher: PasswordHasher): AuthService {
    return new AuthService({
      users: new InMemoryUserRepository(),
      hasher,
      tokens: new FakeTokenIssuer(),
    });
  }

  it('still verifies the password once, against the dummy hash, then rejects', async () => {
    const hasher = new RecordingPasswordHasher();

    const error = await serviceWith(hasher)
      .login(unknown)
      .catch((rejection: unknown) => rejection);

    expect(error).toMatchObject({ code: 'INVALID_CREDENTIALS' });
    expect(hasher.verified).toEqual([{ password: 'any-password', passwordHash: hasher.hashed[0] }]);
  });

  it('computes the dummy hash once, however many logins use it', async () => {
    const hasher = new RecordingPasswordHasher();
    const service = serviceWith(hasher);

    await service.login(unknown).catch(() => undefined);
    await service.login(unknown).catch(() => undefined);

    expect(hasher.hashed).toHaveLength(1);
    expect(hasher.verified).toHaveLength(2);
  });

  // Even a password that happens to match the dummy hash must not log anyone in.
  it('rejects even when the dummy comparison succeeds', async () => {
    const error = await serviceWith(new RecordingPasswordHasher(true))
      .login(unknown)
      .catch((rejection: unknown) => rejection);

    expect(error).toMatchObject({ code: 'INVALID_CREDENTIALS' });
  });
});
