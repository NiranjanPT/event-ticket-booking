import type { PasswordHasher } from '../modules/auth/password-hasher';
import { UserModel } from '../modules/auth/user.model';
import type { Role } from '../modules/auth/user.repository';
import { EventModel } from '../modules/events/event.model';
import type { NewEvent } from '../modules/events/event.repository';
import { DEMO_EVENTS, type DemoEvent } from './demo-events';
import type { DemoAccountCredentials } from './seed-env';

// Upserts are updates, and Mongoose runs the model validators on updates only when asked (D27).
const UPSERT_VALIDATED = { upsert: true, runValidators: true } as const;

// India has no daylight saving, so IST is always UTC+05:30.
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

export interface SeedOptions {
  admin: DemoAccountCredentials;
  user: DemoAccountCredentials;
  // Passed in, never read here, so tests can pin the dates (D5).
  now: Date;
  // Injected so tests hash cheaply; the script passes the production cost.
  hasher: PasswordHasher;
  events?: readonly DemoEvent[];
}

export interface SeedCounts {
  created: number;
  updated: number;
}

export interface SeedResult {
  users: SeedCounts;
  events: SeedCounts;
}

// The day count starts from today's date in India, not in UTC: between 00:00 and 05:30 IST the
// two dates differ, and the demo is shown to an Indian audience.
function startsAtFor(event: DemoEvent, now: Date): Date {
  const istNow = new Date(now.getTime() + IST_OFFSET_MS);
  const istWallClock = Date.UTC(
    istNow.getUTCFullYear(),
    istNow.getUTCMonth(),
    istNow.getUTCDate() + event.daysFromNow,
    event.istHour,
    event.istMinute,
  );
  return new Date(istWallClock - IST_OFFSET_MS);
}

function toNewEvent(event: DemoEvent, now: Date): NewEvent {
  const { daysFromNow: _days, istHour: _hour, istMinute: _minute, ...fields } = event;
  return { ...fields, startsAt: startsAtFor(event, now) };
}

interface UpsertOutcome {
  upsertedCount: number;
  matchedCount: number;
}

function tally(outcomes: UpsertOutcome[]): SeedCounts {
  return {
    created: outcomes.reduce((sum, outcome) => sum + outcome.upsertedCount, 0),
    updated: outcomes.reduce((sum, outcome) => sum + outcome.matchedCount, 0),
  };
}

// Writes through the Mongoose models: the seed is an infrastructure script, not a service, and
// admins can only come from here (D9). Every write is an upsert keyed by a unique field, so a
// re-run resets the demo data in place: ids stay, and bookings keep pointing at their event.
export async function seedDemoData(options: SeedOptions): Promise<SeedResult> {
  const accounts: { name: string; role: Role; credentials: DemoAccountCredentials }[] = [
    { name: 'Demo Admin', role: 'admin', credentials: options.admin },
    { name: 'Demo User', role: 'user', credentials: options.user },
  ];
  const userOutcomes: UpsertOutcome[] = [];
  for (const { name, role, credentials } of accounts) {
    const passwordHash = await options.hasher.hash(credentials.password);
    userOutcomes.push(
      await UserModel.updateOne(
        { email: credentials.email },
        { $set: { name, passwordHash, role } },
        UPSERT_VALIDATED,
      ),
    );
  }

  const eventOutcomes: UpsertOutcome[] = [];
  for (const demoEvent of options.events ?? DEMO_EVENTS) {
    const { code, ...fields } = toNewEvent(demoEvent, options.now);
    eventOutcomes.push(await EventModel.updateOne({ code }, { $set: fields }, UPSERT_VALIDATED));
  }

  return { users: tally(userOutcomes), events: tally(eventOutcomes) };
}
