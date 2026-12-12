import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { BcryptPasswordHasher } from '../../src/modules/auth/bcrypt-password-hasher';
import { UserModel } from '../../src/modules/auth/user.model';
import { BookingModel } from '../../src/modules/bookings/booking.model';
import { EventModel } from '../../src/modules/events/event.model';
import { EVENT_CATEGORIES } from '../../src/modules/events/event.repository';
import { DEMO_EVENTS, type DemoEvent } from '../../src/seed/demo-events';
import { seedDemoData } from '../../src/seed/seed-demo-data';
import { createBooking, createEvent, createUser } from '../helpers/factories';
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

describe('seedDemoData run again', () => {
  it('keeps two accounts and eight events, and reports them as updated', async () => {
    await seed();

    const result = await seed();

    expect(result).toEqual({
      users: { created: 0, updated: 2 },
      events: { created: 0, updated: 8 },
    });
    expect(await UserModel.countDocuments()).toBe(2);
    expect(await EventModel.countDocuments()).toBe(8);
  });

  it('resets every field of a changed demo event but keeps its id', async () => {
    await seed();
    const original = await EventModel.findOne({ code: 'JAZZ-NIGHT' }).lean();
    await EventModel.updateOne(
      { code: 'JAZZ-NIGHT' },
      {
        name: 'Renamed',
        venue: 'Elsewhere',
        category: 'sports',
        priceInPaise: 1,
        seatsAvailable: 7,
        startsAt: new Date('2026-12-01T00:00:00.000Z'),
      },
    );

    await seed();

    const reset = await EventModel.findOne({ code: 'JAZZ-NIGHT' }).lean();
    expect(reset?._id.toString()).toBe(original?._id.toString());
    expect(reset).toMatchObject({
      name: original?.name,
      venue: original?.venue,
      category: original?.category,
      priceInPaise: original?.priceInPaise,
      seatsAvailable: original?.seatsAvailable,
      startsAt: original?.startsAt,
    });
  });

  it("resets a demo account's role and password but keeps its id", async () => {
    await seed();
    const original = await UserModel.findOne({ email: ACCOUNTS.user.email }).lean();
    await UserModel.updateOne(
      { email: ACCOUNTS.user.email },
      { role: 'admin', passwordHash: 'not-a-hash', name: 'Someone' },
    );

    await seed();

    const reset = await UserModel.findOne({ email: ACCOUNTS.user.email }).lean();
    expect(reset?._id.toString()).toBe(original?._id.toString());
    expect(reset).toMatchObject({ name: 'Demo User', role: 'user' });
    expect(await hasher.verify(ACCOUNTS.user.password, reset?.passwordHash ?? '')).toBe(true);
  });

  // Same _id, so a booking made on the demo still shows its event after a re-seed.
  it('keeps existing bookings pointing at their demo event', async () => {
    await seed();
    const jazz = await EventModel.findOne({ code: 'JAZZ-NIGHT' }).lean();
    const booking = await createBooking({ eventId: jazz?._id.toString() });

    await seed();

    const stored = await BookingModel.findById(booking.id).populate<{
      event: { code: string } | null;
    }>('event');
    expect(stored?.event?.code).toBe('JAZZ-NIGHT');
  });

  it('leaves users and events that are not part of the demo alone', async () => {
    const other = await createUser({ email: 'someone@example.com' });
    const otherEvent = await createEvent({ code: 'NOT-DEMO', seatsAvailable: 42 });

    await seed();
    await seed();

    expect(await UserModel.countDocuments()).toBe(3);
    expect(await EventModel.countDocuments()).toBe(9);
    expect(await UserModel.findById(other.id).lean()).toMatchObject({ role: 'user' });
    expect(await EventModel.findById(otherEvent.id).lean()).toMatchObject({
      code: 'NOT-DEMO',
      seatsAvailable: 42,
    });
  });

  it('moves the start dates forward when seeded later', async () => {
    await seed();

    await seed(new Date(NOW.getTime() + 5 * DAY_MS));

    const jazz = await EventModel.findOne({ code: 'JAZZ-NIGHT' }).lean();
    expect(jazz?.startsAt.toISOString()).toBe('2026-12-20T14:00:00.000Z');
  });
});

// Mongoose runs the model validators on updates only when asked (D27). The seed's upserts are
// updates, so a bad row in the demo data must still be refused, not stored.
describe('seedDemoData runs the model validators on its upserts', () => {
  it.each<[string, Partial<DemoEvent>]>([
    ['a decimal price', { priceInPaise: 10.5 }],
    ['negative seats', { seatsAvailable: -1 }],
    // Cast through unknown: the type allows only the four categories, the database must too.
    ['an unknown category', { category: 'opera' as unknown as DemoEvent['category'] }],
  ])('refuses %s on a re-seed and keeps the stored event', async (_case, change) => {
    await seed();
    const before = await EventModel.findOne({ code: 'JAZZ-NIGHT' }).lean();
    const events = DEMO_EVENTS.map((event) =>
      event.code === 'JAZZ-NIGHT' ? { ...event, ...change } : event,
    );

    await expect(seedDemoData({ ...ACCOUNTS, now: NOW, hasher, events })).rejects.toThrow(
      mongoose.Error.ValidationError,
    );

    expect(await EventModel.findOne({ code: 'JAZZ-NIGHT' }).lean()).toMatchObject({
      priceInPaise: before?.priceInPaise,
      seatsAvailable: before?.seatsAvailable,
      category: before?.category,
    });
  });
});
