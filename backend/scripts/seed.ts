// Seeds the demo accounts and events: `npm run seed`, locally or from the "Seed demo data"
// workflow. Safe to run again: it resets the demo data in place (see src/seed/seed-demo-data.ts).
// It prints counts only, never an email, password or connection string.
import 'dotenv/config';
import mongoose from 'mongoose';
import {
  BcryptPasswordHasher,
  DEFAULT_BCRYPT_COST,
} from '../src/modules/auth/bcrypt-password-hasher';
import { loadSeedEnv, type SeedEnv } from '../src/seed/seed-env';
import { type SeedCounts, seedDemoData } from '../src/seed/seed-demo-data';
import { systemClock } from '../src/shared/clock';

function describeCounts(label: string, counts: SeedCounts): string {
  const total = counts.created + counts.updated;
  return `${label}: ${total} (${counts.created} created, ${counts.updated} updated).`;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function seed(env: SeedEnv): Promise<void> {
  await mongoose.connect(env.mongodbUri);
  try {
    const result = await seedDemoData({
      admin: env.admin,
      user: env.user,
      now: systemClock.now(),
      hasher: new BcryptPasswordHasher(DEFAULT_BCRYPT_COST),
    });
    console.log(
      `${describeCounts('Users', result.users)} ${describeCounts('Events', result.events)}`,
    );
  } finally {
    await mongoose.disconnect();
  }
}

let env: SeedEnv | undefined;
try {
  env = loadSeedEnv();
} catch (error) {
  console.error(`Seed refused: ${messageOf(error)}`);
  process.exitCode = 1;
}

if (env) {
  try {
    await seed(env);
  } catch (error) {
    console.error(`Seed failed: ${messageOf(error)}`);
    process.exitCode = 1;
  }
}
