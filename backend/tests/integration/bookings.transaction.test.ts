import type { Express } from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MongoBookingRepository } from '../../src/modules/bookings/mongo-booking.repository';
import { createEvent, createUser, tokenFor } from '../helpers/factories';
import { FakeClock } from '../helpers/fake-clock';
import { buildTestApp } from '../helpers/test-app';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/test-db';

// BR-4: taking the seats and storing the booking succeed together or not at all. The insert is
// made to fail after the seats were taken. This file is kept apart from the others, and every spy
// is restored after each test, so the failing insert can never leak into another test.

const NOW = '2026-12-01T10:00:00.000Z';

let clock: FakeClock;
let app: Express;

async function storedSeats(eventId: string): Promise<number | undefined> {
  const event = await mongoose.connection
    .collection('events')
    .findOne({ _id: new mongoose.Types.ObjectId(eventId) });
  return event?.seatsAvailable;
}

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

describe('POST /api/events/:id/book when the booking insert fails', () => {
  it('returns 500 and gives the seats back', async () => {
    // The error handler logs unexpected errors (D14); silenced here, but checked.
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(MongoBookingRepository.prototype, 'create').mockRejectedValueOnce(
      new Error('insert failed'),
    );
    const event = await createEvent({ seatsAvailable: 5 });
    const token = tokenFor(await createUser(), clock);

    const response = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', `Bearer ${token}`)
      .send({ tickets: 2 });

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' },
    });
    expect(await storedSeats(event.id)).toBe(5);
    expect(await mongoose.connection.collection('bookings').countDocuments()).toBe(0);
    expect(consoleError).toHaveBeenCalledOnce();
  });
});
