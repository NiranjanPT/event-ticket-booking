import type { HydratedDocument } from 'mongoose';
import { ConflictError } from '../../shared/errors';
import { isDuplicateKeyError } from '../../shared/mongo-errors';
import { type UserFields, UserModel } from './user.model';
import type { NewUser, User, UserRepository } from './user.repository';

function toUser(doc: HydratedDocument<UserFields>): User {
  return {
    id: doc._id.toString(),
    name: doc.name,
    email: doc.email,
    role: doc.role,
    passwordHash: doc.passwordHash,
  };
}

export class MongoUserRepository implements UserRepository {
  async create(newUser: NewUser): Promise<User> {
    try {
      return toUser(await UserModel.create(newUser));
    } catch (error) {
      // The unique index decides, not a lookup first: two simultaneous registrations can't both pass it.
      if (isDuplicateKeyError(error)) {
        throw new ConflictError('EMAIL_TAKEN', 'Email is already registered');
      }
      throw error;
    }
  }

  async findByEmail(email: string): Promise<User | null> {
    const doc = await UserModel.findOne({ email });
    return doc ? toUser(doc) : null;
  }
}
