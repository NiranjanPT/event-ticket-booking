import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { EventChanges } from '../../src/modules/events/event.repository';
import { MongoEventRepository } from '../../src/modules/events/mongo-event.repository';
import { createEvent } from '../helpers/factories';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/test-db';

// The API validates first; these model rules protect updates that bypass it, such as the seed
// script's upserts. Mongoose runs them on updates only when asked to (runValidators).

beforeAll(connectTestDb);
afterEach(clearTestDb);
afterAll(closeTestDb);

describe('MongoEventRepository.update runs the model validators', () => {
  it.each<[string, EventChanges]>([
    ['a negative price', { priceInPaise: -1 }],
    ['a decimal price', { priceInPaise: 10.5 }],
    // Cast through unknown: the type allows only the four categories, the database must too.
    ['an unknown category', { category: 'opera' as unknown as EventChanges['category'] }],
  ])('rejects %s with a Mongoose ValidationError and stores nothing', async (_case, changes) => {
    const event = await createEvent();

    await expect(new MongoEventRepository().update(event.id, changes)).rejects.toThrow(
      mongoose.Error.ValidationError,
    );

    const stored = await mongoose.connection
      .collection('events')
      .findOne({ _id: new mongoose.Types.ObjectId(event.id) });
    expect(stored).toMatchObject({
      priceInPaise: event.priceInPaise,
      category: event.category,
    });
  });
});
