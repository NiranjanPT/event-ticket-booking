import type { Express } from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createBooking, createEvent, createUser, tokenFor } from '../helpers/factories';
import { FakeClock } from '../helpers/fake-clock';
import { buildTestApp } from '../helpers/test-app';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/test-db';

// A-11 under load: the owner sends the same cancel twice at once (a double click, a retry).
// Both requests start before either is awaited, so their database work interleaves.

const NOW = '2026-12-01T10:00:00.000Z';

let clock: FakeClock;
let app: Express;

beforeAll(connectTestDb);
beforeEach(() => {
  clock = new FakeClock(NOW);
  app = buildTestApp(clock);
});
afterEach(clearTestDb);
afterAll(closeTestDb);

describe('POST /api/bookings/:id/cancel under concurrent requests', () => {
  it('cancels once and gives the seats back once when the owner cancels twice at once', async () => {
    const owner = await createUser();
    const token = tokenFor(owner, clock);
    const event = await createEvent({ seatsAvailable: 3 });
    const booking = await createBooking({ userId: owner.id, eventId: event.id, tickets: 2 });

    const responses = await Promise.all(
      [1, 2].map(() =>
        request(app)
          .post(`/api/bookings/${booking.id}/cancel`)
          .set('Authorization', `Bearer ${token}`),
      ),
    );

    const outcomes = responses
      .map((response) => `${response.status} ${response.body.error?.code ?? response.body.status}`)
      .sort();
    expect(outcomes).toEqual(['200 cancelled', '409 ALREADY_CANCELLED']);
    const stored = await mongoose.connection
      .collection('events')
      .findOne({ _id: new mongoose.Types.ObjectId(event.id) });
    expect(stored?.seatsAvailable).toBe(5);
    const storedBooking = await mongoose.connection
      .collection('bookings')
      .findOne({ _id: new mongoose.Types.ObjectId(booking.id) });
    expect(storedBooking).toMatchObject({ status: 'cancelled', cancelledAt: new Date(NOW) });
  });
});
