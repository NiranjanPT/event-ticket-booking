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
    // Trimmed like the email: the seed and the factories write here without the API's zod schema.
    name: { type: String, required: true, trim: true },
    // The unique index is what makes duplicate registrations impossible, even when two arrive at once.
    // trim + lowercase repeat the zod normalisation for writes that bypass the API (the seed script).
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['user', 'admin'], required: true, default: 'user' },
  },
  { timestamps: true },
);

export const UserModel = model<UserFields>('User', userSchema);
