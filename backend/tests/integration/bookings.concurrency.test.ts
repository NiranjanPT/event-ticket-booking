import type { Express } from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createEvent, createUser, tokenFor } from '../helpers/factories';
import { FakeClock } from '../helpers/fake-clock';
import { buildTestApp } from '../helpers/test-app';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/test-db';

// BR-2 under load: many users book the same event at the same moment. Every request is started
// before any is awaited, so their database reads and writes interleave like real traffic.

const NOW = '2026-12-01T10:00:00.000Z';

let clock: FakeClock;
let app: Express;

async function storedSeats(eventId: string): Promise<number | undefined> {
  const event = await mongoose.connection
    .collection('events')
    .findOne({ _id: new mongoose.Types.ObjectId(eventId) });
  return event?.seatsAvailable;
}

// One token per distinct user, created one after another so only the bookings run concurrently.
async function tokensForUsers(count: number): Promise<string[]> {
  const tokens: string[] = [];
  for (let i = 0; i < count; i += 1) {
    tokens.push(tokenFor(await createUser(), clock));
  }
  return tokens;
}

// Sends every booking at once and summarises the outcome, so a failure shows the whole picture.
async function bookAtOnce(eventId: string, tokens: string[], tickets: number) {
  const responses = await Promise.all(
    tokens.map((token) =>
      request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${token}`)
        .send({ tickets }),
    ),
  );
  const refused = responses.filter((response) => response.status !== 201);
  return {
    created: responses.length - refused.length,
    refusedWith: refused.map((response) => `${response.status} ${response.body.error?.code}`),
    seatsLeft: await storedSeats(eventId),
    bookingsStored: await mongoose.connection.collection('bookings').countDocuments(),
  };
}

beforeAll(connectTestDb);
beforeEach(() => {
  clock = new FakeClock(NOW);
  app = buildTestApp(clock);
});
afterEach(clearTestDb);
afterAll(closeTestDb);

describe('POST /api/events/:id/book under concurrent requests', () => {
  it('sells exactly 5 seats when 10 users each book 1 at once', async () => {
    const event = await createEvent({ seatsAvailable: 5 });
    const tokens = await tokensForUsers(10);

    const outcome = await bookAtOnce(event.id, tokens, 1);

    expect(outcome).toEqual({
      created: 5,
      refusedWith: Array(5).fill('409 NOT_ENOUGH_SEATS'),
      seatsLeft: 0,
      bookingsStored: 5,
    });
  });

  it('lets only one of 3 users book 3 of 5 seats at once', async () => {
    const event = await createEvent({ seatsAvailable: 5 });
    const tokens = await tokensForUsers(3);

    const outcome = await bookAtOnce(event.id, tokens, 3);

    expect(outcome).toEqual({
      created: 1,
      refusedWith: Array(2).fill('409 NOT_ENOUGH_SEATS'),
      seatsLeft: 2,
      bookingsStored: 1,
    });
  });
});
