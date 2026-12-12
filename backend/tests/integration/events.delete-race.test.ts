import type { Express } from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MongoBookingRepository } from '../../src/modules/bookings/mongo-booking.repository';
import type { Transaction } from '../../src/shared/unit-of-work';
import { createEvent, createUser, tokenFor } from '../helpers/factories';
import { FakeClock } from '../helpers/fake-clock';
import { buildTestApp } from '../helpers/test-app';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/test-db';

// A-13 under a race: a booking commits after the delete has checked for confirmed bookings but
// before it deletes the event. The race is made deterministic: the check is wrapped so that a
// whole booking request runs between its answer and the delete. This file is kept apart from
// the others, and every spy is restored after each test.

const NOW = '2026-12-01T10:00:00.000Z';

let clock: FakeClock;
let app: Express;

beforeAll(connectTestDb);
beforeEach(() => {
  clock = new FakeClock(NOW);
  app = buildTestApp(clock);
});
afterEach(async () => {
  vi.restoreAllMocks();
  await clearTestDb();
});
afterAll(closeTestDb);

describe('DELETE /api/events/:id racing a booking', () => {
  it('refuses the delete when a booking commits between the check and the delete', async () => {
    const adminToken = tokenFor(await createUser({ role: 'admin' }), clock);
    const userToken = tokenFor(await createUser(), clock);
    const event = await createEvent({ seatsAvailable: 5 });

    const realCheck = MongoBookingRepository.prototype.hasConfirmedBookings;
    const check = vi
      .spyOn(MongoBookingRepository.prototype, 'hasConfirmedBookings')
      .mockImplementationOnce(async function (
        this: MongoBookingRepository,
        eventId: string,
        tx?: Transaction,
      ) {
        const answer = await realCheck.call(this, eventId, tx); // false: no bookings yet
        await request(app)
          .post(`/api/events/${eventId}/book`)
          .set('Authorization', `Bearer ${userToken}`)
          .send({ tickets: 1 })
          .expect(201);
        return answer; // now stale
      });

    const response = await request(app)
      .delete(`/api/events/${event.id}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect({
      status: response.status,
      code: response.body.error?.code,
      eventKept: (await mongoose.connection.collection('events').countDocuments()) === 1,
      confirmedBookings: await mongoose.connection
        .collection('bookings')
        .countDocuments({ status: 'confirmed' }),
    }).toEqual({ status: 409, code: 'EVENT_HAS_BOOKINGS', eventKept: true, confirmedBookings: 1 });
    // The first answer went stale, so the delete ran again and checked a second time.
    expect(check).toHaveBeenCalledTimes(2);
  });
});
