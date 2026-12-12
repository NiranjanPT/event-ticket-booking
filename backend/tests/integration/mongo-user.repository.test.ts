import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { MongoUserRepository } from '../../src/modules/auth/mongo-user.repository';
import type { Role } from '../../src/modules/auth/user.repository';
import { ConflictError } from '../../src/shared/errors';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/test-db';

beforeAll(connectTestDb);
afterEach(clearTestDb);
afterAll(closeTestDb);

describe('MongoUserRepository.create', () => {
  // Only a duplicate email becomes EMAIL_TAKEN; any other failure is a bug and must surface as
  // itself (and so as a 500), not be disguised as a conflict.
  it('rethrows an error that is not a duplicate key unchanged', async () => {
    const attempt = new MongoUserRepository().create({
      name: 'Ada',
      email: 'ada@example.com',
      passwordHash: 'hash',
      // Cast through unknown: the type allows only user and admin, the model must refuse others.
      role: 'root' as unknown as Role,
    });

    const error = await attempt.catch((rejection: unknown) => rejection);
    expect(error).toBeInstanceOf(mongoose.Error.ValidationError);
    expect(error).not.toBeInstanceOf(ConflictError);
  });
});
