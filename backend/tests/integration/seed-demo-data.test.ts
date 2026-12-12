import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { BcryptPasswordHasher } from '../../src/modules/auth/bcrypt-password-hasher';
import { UserModel } from '../../src/modules/auth/user.model';
import { EVENT_CATEGORIES } from '../../src/modules/events/event.repository';
import { EventModel } from '../../src/modules/events/event.model';
import { seedDemoData } from '../../src/seed/seed-demo-data';
import { TEST_BCRYPT_COST } from '../helpers/test-app';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/test-db';

// 12:00 IST on 12 Dec 2026.
const NOW = new Date('2026-12-12T06:30:00.000Z');
const DAY_MS = 24 * 60 * 60 * 1000;

const hasher = new BcryptPasswordHasher(TEST_BCRYPT_COST);

const ACCOUNTS = {
  admin: { email: 'admin@example.com', password: 'admin-password' },
  user: { email: 'user@example.com', password: 'user-password' },
};

function seed(now: Date = NOW) {
  return seedDemoData({ ...ACCOUNTS, now, hasher });
}

beforeAll(connectTestDb);
afterEach(clearTestDb);
afterAll(closeTestDb);

describe('seedDemoData on an empty database', () => {
  it('creates the two demo accounts and the eight demo events, and counts them', async () => {
    const result = await seed();

    expect(result).toEqual({
      users: { created: 2, updated: 0 },
      events: { created: 8, updated: 0 },
    });
    expect(await UserModel.countDocuments()).toBe(2);
    expect(await EventModel.countDocuments()).toBe(8);
  });

  it('stores the admin as admin and the user as user, with hashed passwords that verify', async () => {
    await seed();

    const admin = await UserModel.findOne({ email: ACCOUNTS.admin.email }).lean();
    const user = await UserModel.findOne({ email: ACCOUNTS.user.email }).lean();
    expect(admin).toMatchObject({ name: 'Demo Admin', role: 'admin' });
    expect(user).toMatchObject({ name: 'Demo User', role: 'user' });
    expect(admin?.passwordHash).not.toBe(ACCOUNTS.admin.password);
    expect(await hasher.verify(ACCOUNTS.admin.password, admin?.passwordHash ?? '')).toBe(true);
    expect(await hasher.verify(ACCOUNTS.user.password, user?.passwordHash ?? '')).toBe(true);
  });

  it('spreads the events over all four categories, with unique codes', async () => {
    await seed();

    const events = await EventModel.find().lean();
    expect(new Set(events.map((event) => event.code)).size).toBe(8);
    expect(new Set(events.map((event) => event.category))).toEqual(new Set(EVENT_CATEGORIES));
  });

  // The UI's "only N left" and "Sold out" states need one event each to show.
  it('includes one event with only 3 seats and one sold-out event', async () => {
    await seed();

    const seats = (await EventModel.find().lean()).map((event) => event.seatsAvailable);
    expect(seats.filter((count) => count === 3)).toHaveLength(1);
    expect(seats.filter((count) => count === 0)).toHaveLength(1);
  });

  // Relative to now, so the demo stays upcoming whenever it is seeded.
  it('starts every event between 2 and 61 days after now', async () => {
    await seed();

    for (const event of await EventModel.find().lean()) {
      const ahead = event.startsAt.getTime() - NOW.getTime();
      expect(ahead).toBeGreaterThan(2 * DAY_MS);
      expect(ahead).toBeLessThanOrEqual(61 * DAY_MS);
    }
  });

  // JAZZ-NIGHT is 3 days out at 19:30 IST (14:00 UTC). At 01:30 IST it is already the next
  // day in India, while UTC is still on the previous one, so the days count from the IST date.
  it.each([
    ['midday IST', '2026-12-12T06:30:00.000Z', '2026-12-15T14:00:00.000Z'],
    [
      '01:30 IST, still the day before in UTC',
      '2026-12-12T20:00:00.000Z',
      '2026-12-16T14:00:00.000Z',
    ],
  ])('counts the days from the IST date at %s', async (_case, now, expected) => {
    await seed(new Date(now));

    const jazz = await EventModel.findOne({ code: 'JAZZ-NIGHT' }).lean();
    expect(jazz?.startsAt.toISOString()).toBe(expected);
  });
});
