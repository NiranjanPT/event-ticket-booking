import { z } from 'zod';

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
      .min(8, { error: 'must be at least 8 characters' }),
  },
  { error: 'must be a JSON object' },
);
