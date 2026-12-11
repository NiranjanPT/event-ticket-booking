import type { HydratedDocument } from 'mongoose';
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
    return toUser(await UserModel.create(newUser));
  }
}
