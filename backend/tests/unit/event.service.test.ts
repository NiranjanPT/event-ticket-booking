import { beforeEach, describe, expect, it } from 'vitest';
import type { ConfirmedBookingCheck } from '../../src/modules/events/confirmed-booking-check';
import type { NewEvent } from '../../src/modules/events/event.repository';
import { EventService } from '../../src/modules/events/event.service';
import { ConflictError, NotFoundError, ValidationError } from '../../src/shared/errors';
import type { Transaction } from '../../src/shared/unit-of-work';
import { FakeClock } from '../helpers/fake-clock';
import { FAKE_TX, FakeUnitOfWork } from '../helpers/fake-unit-of-work';
import {
  CREATED_AT,
  InMemoryEventRepository,
  UPDATED_AT,
} from '../helpers/in-memory-event.repository';

const NOW = '2026-12-01T10:00:00.000Z';

// Says yes for the event ids a test puts in it; which bookings count as confirmed is the
// Mongo query's job (integration tests).
class FakeConfirmedBookings implements ConfirmedBookingCheck {
  readonly eventIds = new Set<string>();
  // The transaction each check ran in.
  readonly transactions: (Transaction | undefined)[] = [];

  async hasConfirmedBookings(eventId: string, tx?: Transaction): Promise<boolean> {
    this.transactions.push(tx);
    return this.eventIds.has(eventId);
  }
}

// Every test builds the service here, so a new dependency changes one place.
function serviceWith(
  events: InMemoryEventRepository,
  confirmedBookings = new FakeConfirmedBookings(),
  unitOfWork = new FakeUnitOfWork(),
): EventService {
  return new EventService({ events, clock: new FakeClock(NOW), confirmedBookings, unitOfWork });
}

const rockNight: NewEvent = {
  code: 'ROCK24',
  name: 'Rock Night',
  venue: 'NSCI Dome, Mumbai',
  category: 'concert',
  startsAt: new Date('2026-12-24T14:30:00.000Z'),
  priceInPaise: 149900,
  seatsAvailable: 500,
};

describe('EventService.create', () => {
  let events: InMemoryEventRepository;
  let service: EventService;

  beforeEach(() => {
    events = new InMemoryEventRepository();
    service = serviceWith(events);
  });

  it('stores the new event through the repository', async () => {
    await service.create(rockNight);

    expect(events.saved).toEqual([
      { id: '1', ...rockNight, createdAt: CREATED_AT, updatedAt: CREATED_AT },
    ]);
  });

  it('returns the stored event with its id', async () => {
    const event = await service.create(rockNight);

    expect(event).toEqual({ id: '1', ...rockNight, createdAt: CREATED_AT, updatedAt: CREATED_AT });
  });
});

describe('EventService.create with a startsAt that is not in the future', () => {
  let events: InMemoryEventRepository;
  let service: EventService;

  beforeEach(() => {
    events = new InMemoryEventRepository();
    service = serviceWith(events);
  });

  // An event starting exactly now has already started (SPEC section 1), so it is rejected too.
  it.each([
    ['exactly now', NOW],
    ['1 ms before now', '2026-12-01T09:59:59.999Z'],
    ['a day before now', '2026-11-30T10:00:00.000Z'],
  ])(
    'rejects %s with a VALIDATION_ERROR on startsAt and stores nothing',
    async (_case, startsAt) => {
      const creating = service.create({ ...rockNight, startsAt: new Date(startsAt) });

      await expect(creating).rejects.toThrow(ValidationError);
      await expect(creating).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
        details: { startsAt: 'must be in the future' },
      });
      expect(events.saved).toEqual([]);
    },
  );

  it('accepts an event starting 1 ms after now', async () => {
    await service.create({ ...rockNight, startsAt: new Date('2026-12-01T10:00:00.001Z') });

    expect(events.saved).toHaveLength(1);
  });
});

describe('EventService.listUpcoming', () => {
  it("asks the repository for the events after the clock's now and returns them", async () => {
    const events = new InMemoryEventRepository();
    const service = serviceWith(events);
    const upcoming = await events.create(rockNight);
    await events.create({
      ...rockNight,
      code: 'OLD1',
      startsAt: new Date('2026-11-01T10:00:00.000Z'),
    });

    const listed = await service.listUpcoming();

    expect(events.upcomingQueries).toEqual([new Date(NOW)]);
    expect(listed).toEqual([upcoming]);
  });
});

describe('EventService.update', () => {
  let events: InMemoryEventRepository;
  let service: EventService;

  beforeEach(() => {
    events = new InMemoryEventRepository();
    service = serviceWith(events);
  });

  it('passes the id and the changes to the repository and returns the updated event', async () => {
    const stored = await events.create(rockNight);

    const updated = await service.update(stored.id, { name: 'Rock Night II', priceInPaise: 99900 });

    expect(events.updateCalls).toEqual([
      { id: stored.id, changes: { name: 'Rock Night II', priceInPaise: 99900 } },
    ]);
    expect(updated).toEqual({
      ...stored,
      name: 'Rock Night II',
      priceInPaise: 99900,
      updatedAt: UPDATED_AT,
    });
  });

  it('throws NotFoundError EVENT_NOT_FOUND when no event has the id', async () => {
    const updating = service.update('missing', { name: 'Rock Night II' });

    await expect(updating).rejects.toThrow(NotFoundError);
    await expect(updating).rejects.toMatchObject({
      code: 'EVENT_NOT_FOUND',
      message: 'Event not found',
    });
  });
});

describe('EventService.update with a new startsAt', () => {
  let events: InMemoryEventRepository;
  let service: EventService;

  beforeEach(() => {
    events = new InMemoryEventRepository();
    service = serviceWith(events);
  });

  // An event can't be moved to a start that has already passed (A-3).
  it.each([
    ['exactly now', NOW],
    ['1 ms before now', '2026-12-01T09:59:59.999Z'],
  ])(
    'rejects %s with a VALIDATION_ERROR on startsAt without calling the repository',
    async (_case, startsAt) => {
      const stored = await events.create(rockNight);

      const updating = service.update(stored.id, { startsAt: new Date(startsAt) });

      await expect(updating).rejects.toThrow(ValidationError);
      await expect(updating).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
        details: { startsAt: 'must be in the future' },
      });
      expect(events.updateCalls).toEqual([]);
    },
  );

  // Editing an event that has already started is allowed (A-4); only a new startsAt is checked.
  it('updates an event that has already started when startsAt is not sent', async () => {
    const started = await events.create({
      ...rockNight,
      startsAt: new Date('2026-11-01T10:00:00.000Z'),
    });

    const updated = await service.update(started.id, { name: 'Rock Night (fixed typo)' });

    expect(updated.name).toBe('Rock Night (fixed typo)');
  });
});

describe('EventService.addSeats', () => {
  let events: InMemoryEventRepository;
  let service: EventService;

  beforeEach(() => {
    events = new InMemoryEventRepository();
    service = serviceWith(events);
  });

  it("adds the seats to the event at the clock's now and returns the updated event", async () => {
    const stored = await events.create({ ...rockNight, seatsAvailable: 5 });

    const updated = await service.addSeats(stored.id, 3);

    expect(updated).toEqual({ ...stored, seatsAvailable: 8 });
    expect(events.saved[0].seatsAvailable).toBe(8);
    expect(events.addSeatsCalls).toEqual([
      { id: stored.id, seats: 3, now: new Date(NOW), tx: undefined },
    ]);
  });

  // Mongoose runs no validators on $inc, so the service refuses a bad count itself, also from a
  // caller that bypasses the types (hence the casts). The cap keeps seats far from unsafe integers (A-12).
  it.each<[string, unknown]>([
    ['0', 0],
    ['-1', -1],
    ['2.5', 2.5],
    ['the string "2"', '2'],
    ['null', null],
    ['undefined', undefined],
    ['10001 (above the cap)', 10001],
  ])(
    'rejects %s seats with INVALID_SEAT_COUNT without calling the repository',
    async (_case, seats) => {
      const stored = await events.create({ ...rockNight, seatsAvailable: 5 });

      const adding = service.addSeats(stored.id, seats as number);

      await expect(adding).rejects.toThrow(ValidationError);
      await expect(adding).rejects.toMatchObject({ code: 'INVALID_SEAT_COUNT' });
      expect(events.addSeatsCalls).toEqual([]);
      expect(events.saved[0].seatsAvailable).toBe(5);
    },
  );

  it('accepts 10000 seats, the cap', async () => {
    const stored = await events.create({ ...rockNight, seatsAvailable: 5 });

    const updated = await service.addSeats(stored.id, 10000);

    expect(updated.seatsAvailable).toBe(10005);
  });

  it('throws NotFoundError EVENT_NOT_FOUND when no event has the id', async () => {
    const adding = service.addSeats('missing', 3);

    await expect(adding).rejects.toThrow(NotFoundError);
    await expect(adding).rejects.toMatchObject({ code: 'EVENT_NOT_FOUND' });
  });

  // Seats added to an event that has started could never be sold (A-9). Starting exactly now
  // counts as started (SPEC section 1).
  it.each([
    ['exactly now', NOW],
    ['1 ms before now', '2026-12-01T09:59:59.999Z'],
  ])(
    'throws EVENT_ALREADY_STARTED for an event starting %s and keeps its seats',
    async (_case, startsAt) => {
      const stored = await events.create({
        ...rockNight,
        startsAt: new Date(startsAt),
        seatsAvailable: 5,
      });

      const adding = service.addSeats(stored.id, 3);

      await expect(adding).rejects.toThrow(ConflictError);
      await expect(adding).rejects.toMatchObject({ code: 'EVENT_ALREADY_STARTED' });
      expect(events.saved[0].seatsAvailable).toBe(5);
    },
  );
});

describe('EventService.delete', () => {
  let events: InMemoryEventRepository;
  let confirmedBookings: FakeConfirmedBookings;
  let unitOfWork: FakeUnitOfWork;
  let service: EventService;

  beforeEach(() => {
    events = new InMemoryEventRepository();
    confirmedBookings = new FakeConfirmedBookings();
    unitOfWork = new FakeUnitOfWork();
    service = serviceWith(events, confirmedBookings, unitOfWork);
  });

  it('deletes the event', async () => {
    const kept = await events.create({ ...rockNight, code: 'KEEP1' });
    const doomed = await events.create(rockNight);

    await service.delete(doomed.id);

    expect(events.saved).toEqual([kept]);
  });

  // The check and the delete share one transaction, so a booking that commits in between makes
  // the delete conflict and run again (the race itself is an integration test).
  it('checks for confirmed bookings and deletes in one unit of work', async () => {
    const doomed = await events.create(rockNight);

    await service.delete(doomed.id);

    expect(unitOfWork.runs).toBe(1);
    expect(confirmedBookings.transactions).toEqual([FAKE_TX]);
    expect(events.deleteTransactions).toEqual([FAKE_TX]);
  });

  // A-13: confirmed ticket holders must not lose their event without warning.
  it('throws EVENT_HAS_BOOKINGS and keeps an event with confirmed bookings', async () => {
    const booked = await events.create(rockNight);
    confirmedBookings.eventIds.add(booked.id);

    const deleting = service.delete(booked.id);

    await expect(deleting).rejects.toThrow(ConflictError);
    await expect(deleting).rejects.toMatchObject({
      code: 'EVENT_HAS_BOOKINGS',
      message: 'Event has confirmed bookings',
    });
    expect(events.saved).toEqual([booked]);
  });

  it('throws NotFoundError EVENT_NOT_FOUND when no event has the id', async () => {
    const deleting = service.delete('missing');

    await expect(deleting).rejects.toThrow(NotFoundError);
    await expect(deleting).rejects.toMatchObject({
      code: 'EVENT_NOT_FOUND',
      message: 'Event not found',
    });
  });
});

describe('EventService.search', () => {
  it("asks the repository for the upcoming events after the clock's now with the filters", async () => {
    const events = new InMemoryEventRepository();
    const service = serviceWith(events);
    const upcoming = await events.create(rockNight);
    const filters = { name: 'rock', category: 'concert' as const, minPrice: 0, maxPrice: 200000 };

    const found = await service.search(filters);

    expect(events.upcomingQueries).toEqual([new Date(NOW)]);
    expect(events.filterQueries).toEqual([filters]);
    expect(found).toEqual([upcoming]);
  });
});
