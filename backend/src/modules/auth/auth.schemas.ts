import { z } from 'zod';

// bcrypt ignores every byte after the 72nd, so a longer password would be silently cut short (A-26).
const BCRYPT_MAX_PASSWORD_BYTES = 72;

// Unknown keys such as `role` are stripped, so they never reach the service (A-20).
export const registerBodySchema = z.object(
  {
    name: z.string({ error: 'is required' }).trim().min(1, { error: 'is required' }),
    // Normalised before the format check, so "  Alice@Example.COM " is accepted and stored once (SPEC 3.1).
    email: z
      .string({ error: 'must be a valid email' })
      .trim()
      .toLowerCase()
      .pipe(z.email({ error: 'must be a valid email' })),
    password: z
      .string({ error: 'must be at least 8 characters' })
      .min(8, { error: 'must be at least 8 characters' })
      .refine((password) => Buffer.byteLength(password, 'utf8') <= BCRYPT_MAX_PASSWORD_BYTES, {
        error: 'must be at most 72 bytes',
      }),
  },
  { error: 'must be a JSON object' },
);

// Login only needs two non-empty strings; a malformed email simply matches no account (SPEC 3.1).
export const loginBodySchema = z.object(
  {
    // Trimmed first, so "   " counts as empty. Case is handled by the User model's lowercase setter,
    // which Mongoose also applies to the findOne filter.
    email: z
      .string({ error: 'must be a non-empty string' })
      .trim()
      .min(1, { error: 'must be a non-empty string' }),
    password: z
      .string({ error: 'must be a non-empty string' })
      .min(1, { error: 'must be a non-empty string' }),
  },
  { error: 'must be a JSON object' },
);
