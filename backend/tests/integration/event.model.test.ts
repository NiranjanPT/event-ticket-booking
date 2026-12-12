import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { NewEvent } from '../../src/modules/events/event.repository';
import { createEvent } from '../helpers/factories';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/test-db';

// The API validates first; these rules protect writes that bypass it, such as the seed script
// and the test factories (defence in depth, as for the User email in P3).

beforeAll(connectTestDb);
afterEach(clearTestDb);
afterAll(closeTestDb);

describe('EventModel on direct writes', () => {
  it('trims and uppercases the code', async () => {
    await createEvent({ code: '  jazz9 ' });

    const stored = await mongoose.connection.collection('events').findOne();
    expect(stored?.code).toBe('JAZZ9');
  });

  // SPEC section 4: name and venue are stored trimmed, whoever writes them.
  it('trims the name and the venue', async () => {
    await createEvent({ name: '  Jazz Night ', venue: ' Harbour Hall  ' });

    const stored = await mongoose.connection.collection('events').findOne();
    expect(stored).toMatchObject({ name: 'Jazz Night', venue: 'Harbour Hall' });
  });
});

describe('EventModel rejects values the API would never send', () => {
  it.each<[string, Partial<NewEvent>]>([
    ['a negative price', { priceInPaise: -1 }],
    ['a decimal price', { priceInPaise: 10.5 }],
    ['negative seats', { seatsAvailable: -1 }],
    ['decimal seats', { seatsAvailable: 2.5 }],
    // Cast through unknown: the type allows only the four categories, the database must too.
    ['an unknown category', { category: 'opera' as unknown as NewEvent['category'] }],
  ])('rejects %s with a Mongoose ValidationError and stores nothing', async (_case, overrides) => {
    await expect(createEvent(overrides)).rejects.toThrow(mongoose.Error.ValidationError);

    expect(await mongoose.connection.collection('events').countDocuments()).toBe(0);
  });

  // The factory relies on these: tests need started and sold-out events.
  it.each<[string, Partial<NewEvent>]>([
    ['an event that has already started', { startsAt: new Date('2020-01-01T00:00:00.000Z') }],
    ['a sold-out event with 0 seats and a free ticket', { seatsAvailable: 0, priceInPaise: 0 }],
  ])('still accepts %s', async (_case, overrides) => {
    await createEvent(overrides);

    expect(await mongoose.connection.collection('events').countDocuments()).toBe(1);
  });
});
