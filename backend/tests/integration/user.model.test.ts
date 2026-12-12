import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createUser } from '../helpers/factories';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/test-db';

// The API normalises first; these rules protect writes that bypass it, such as the seed script
// and the test factories (defence in depth, D19).

beforeAll(connectTestDb);
afterEach(clearTestDb);
afterAll(closeTestDb);

describe('UserModel on direct writes', () => {
  it('trims and lowercases the email', async () => {
    await createUser({ email: '  Alice@Example.COM ' });

    const stored = await mongoose.connection.collection('users').findOne();
    expect(stored?.email).toBe('alice@example.com');
  });

  // SPEC section 4: the name is stored trimmed, whoever writes it.
  it('trims the name', async () => {
    await createUser({ name: '  Alice Rao ' });

    const stored = await mongoose.connection.collection('users').findOne();
    expect(stored?.name).toBe('Alice Rao');
  });
});
