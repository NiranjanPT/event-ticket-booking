import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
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
});
