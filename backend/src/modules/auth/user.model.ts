import { model, Schema } from 'mongoose';
import type { Role } from './user.repository';

export interface UserFields {
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
}

const userSchema = new Schema<UserFields>(
  {
    name: { type: String, required: true },
    // The unique index is what makes duplicate registrations impossible, even when two arrive at once.
    email: { type: String, required: true, unique: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['user', 'admin'], required: true, default: 'user' },
  },
  { timestamps: true },
);

export const UserModel = model<UserFields>('User', userSchema);
