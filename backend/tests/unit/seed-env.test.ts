import { describe, expect, it } from 'vitest';
import { loadSeedEnv } from '../../src/seed/seed-env';

const VALID_ENV = {
  MONGODB_URI: 'mongodb://localhost:27017/demo',
  SEED_ADMIN_EMAIL: '  Admin@Example.COM ',
  SEED_ADMIN_PASSWORD: 'admin-password',
  SEED_USER_EMAIL: 'user@example.com',
  SEED_USER_PASSWORD: 'user-password',
};

const KEYS = Object.keys(VALID_ENV) as (keyof typeof VALID_ENV)[];

function envWithout(key: keyof typeof VALID_ENV): NodeJS.ProcessEnv {
  const { [key]: _removed, ...rest } = VALID_ENV;
  return rest;
}

function messageOf(attempt: () => unknown): string {
  try {
    attempt();
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  throw new Error('expected a refusal, but the environment was accepted');
}

describe('loadSeedEnv', () => {
  it('returns the settings, with both emails trimmed and lowercased', () => {
    expect(loadSeedEnv(VALID_ENV)).toEqual({
      mongodbUri: 'mongodb://localhost:27017/demo',
      admin: { email: 'admin@example.com', password: 'admin-password' },
      user: { email: 'user@example.com', password: 'user-password' },
    });
  });

  it.each(KEYS)('refuses a missing %s, naming it', (key) => {
    expect(() => loadSeedEnv(envWithout(key))).toThrow(
      `Invalid seed environment: ${key} (is required)`,
    );
  });

  // An Actions secret that was never added arrives as an empty string, not as a missing key.
  it.each(KEYS)('refuses an empty %s, as an unset GitHub secret arrives', (key) => {
    expect(() => loadSeedEnv({ ...VALID_ENV, [key]: '' })).toThrow(`${key} (is required)`);
  });

  // The same rules as registration (SPEC 3.1), so the demo accounts could have registered too.
  it.each([
    ['SEED_ADMIN_PASSWORD', 'seven77', 'must be at least 8 characters'],
    ['SEED_USER_PASSWORD', 'seven77', 'must be at least 8 characters'],
    ['SEED_ADMIN_PASSWORD', 'a'.repeat(73), 'must be at most 72 bytes'],
    ['SEED_USER_PASSWORD', 'a'.repeat(73), 'must be at most 72 bytes'],
    ['SEED_ADMIN_EMAIL', 'not-an-email', 'must be a valid email'],
    ['SEED_USER_EMAIL', 'not-an-email', 'must be a valid email'],
  ])('refuses %s = %j: %s', (key, value, message) => {
    expect(() => loadSeedEnv({ ...VALID_ENV, [key]: value })).toThrow(`${key} (${message})`);
  });

  it('accepts a password of exactly 8 characters', () => {
    expect(loadSeedEnv({ ...VALID_ENV, SEED_USER_PASSWORD: 'eight888' }).user.password).toBe(
      'eight888',
    );
  });

  // The user upsert would otherwise find the admin by email and turn it into a plain user.
  it('refuses the same email for the admin and the user, in any case', () => {
    expect(() => loadSeedEnv({ ...VALID_ENV, SEED_USER_EMAIL: 'ADMIN@example.com' })).toThrow(
      'SEED_USER_EMAIL (must differ from SEED_ADMIN_EMAIL)',
    );
  });

  // The message ends up in the Actions log, so it names keys and never repeats a value.
  it('lists every problem at once and never shows a value', () => {
    const message = messageOf(() =>
      loadSeedEnv({
        ...VALID_ENV,
        SEED_ADMIN_PASSWORD: 'short12',
        SEED_USER_EMAIL: 'secret-but-bad',
      }),
    );

    expect(message).toContain('SEED_ADMIN_PASSWORD (must be at least 8 characters)');
    expect(message).toContain('SEED_USER_EMAIL (must be a valid email)');
    expect(message).not.toContain('short12');
    expect(message).not.toContain('secret-but-bad');
  });
});
