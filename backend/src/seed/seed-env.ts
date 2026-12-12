import { z } from 'zod';
import { registerBodySchema } from '../modules/auth/auth.schemas';

// An Actions secret that was never added arrives as an empty string, so empty counts as missing.
const required = () => z.string({ error: 'is required' }).min(1, { error: 'is required' });

// The registration rules (SPEC 3.1), so a demo account is one the API itself would accept.
const email = () => required().pipe(registerBodySchema.shape.email);
const password = () => required().pipe(registerBodySchema.shape.password);

const seedEnvSchema = z
  .object({
    MONGODB_URI: required(),
    SEED_ADMIN_EMAIL: email(),
    SEED_ADMIN_PASSWORD: password(),
    SEED_USER_EMAIL: email(),
    SEED_USER_PASSWORD: password(),
  })
  // Users are upserted by email, so one shared email would turn the admin into a plain user.
  .refine((env) => env.SEED_ADMIN_EMAIL !== env.SEED_USER_EMAIL, {
    path: ['SEED_USER_EMAIL'],
    error: 'must differ from SEED_ADMIN_EMAIL',
  });

export interface DemoAccountCredentials {
  email: string;
  password: string;
}

export interface SeedEnv {
  mongodbUri: string;
  admin: DemoAccountCredentials;
  user: DemoAccountCredentials;
}

// Refuses to seed with every bad key listed. The message reaches the Actions log, so it names
// keys and zod's messages only, never a value.
export function loadSeedEnv(source: NodeJS.ProcessEnv = process.env): SeedEnv {
  const result = seedEnvSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues.map(
      (issue) => `${issue.path.join('.')} (${issue.message})`,
    );
    throw new Error(`Invalid seed environment: ${problems.join(', ')}`);
  }
  const env = result.data;
  return {
    mongodbUri: env.MONGODB_URI,
    admin: { email: env.SEED_ADMIN_EMAIL, password: env.SEED_ADMIN_PASSWORD },
    user: { email: env.SEED_USER_EMAIL, password: env.SEED_USER_PASSWORD },
  };
}
