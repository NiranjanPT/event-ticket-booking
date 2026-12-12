import { beforeEach, describe, expect, it } from 'vitest';
import type {
  Event,
  EventChanges,
  EventFilters,
  EventRepository,
  NewEvent,
} from '../../src/modules/events/event.repository';
import { EventService } from '../../src/modules/events/event.service';
import { NotFoundError, ValidationError } from '../../src/shared/errors';
import { FakeClock } from '../helpers/fake-clock';

const NOW = '2026-12-01T10:00:00.000Z';
const CREATED_AT = new Date('2026-12-01T09:00:00.000Z');
const UPDATED_AT = new Date('2026-12-01T09:30:00.000Z');

class InMemoryEventRepository implements EventRepository {
  readonly saved: Event[] = [];

  async create(newEvent: NewEvent): Promise<Event> {
    const event = {
      id: String(this.saved.length + 1),
      ...newEvent,
      createdAt: CREATED_AT,
      updatedAt: CREATED_AT,
    };
    this.saved.push(event);
    return event;
  }

  // Records the instant it was asked about, so tests can check the service passed the clock's now.
  readonly upcomingQueries: Date[] = [];

  // The filters each call received; filtering itself is the Mongo repository's job.
  readonly filterQueries: (EventFilters | undefined)[] = [];

  async findUpcoming(after: Date, filters?: EventFilters): Promise<Event[]> {
    this.upcomingQueries.push(after);
    this.filterQueries.push(filters);
    return this.saved.filter((event) => event.startsAt > after);
  }

  // Records every call, so tests can check what the service asked for (or that it asked nothing).
  readonly updateCalls: { id: string; changes: EventChanges }[] = [];

  async update(id: string, changes: EventChanges): Promise<Event | null> {
    this.updateCalls.push({ id, changes });
    const index = this.saved.findIndex((event) => event.id === id);
    if (index === -1) return null;
    const updated = { ...this.saved[index], ...changes, updatedAt: UPDATED_AT };
    this.saved[index] = updated;
    return updated;
  }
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
    service = new EventService({ events, clock: new FakeClock(NOW) });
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
    service = new EventService({ events, clock: new FakeClock(NOW) });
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
    const service = new EventService({ events, clock: new FakeClock(NOW) });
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
    service = new EventService({ events, clock: new FakeClock(NOW) });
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
    service = new EventService({ events, clock: new FakeClock(NOW) });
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

describe('EventService.search', () => {
  it("asks the repository for the upcoming events after the clock's now with the filters", async () => {
    const events = new InMemoryEventRepository();
    const service = new EventService({ events, clock: new FakeClock(NOW) });
    const upcoming = await events.create(rockNight);
    const filters = { name: 'rock', category: 'concert' as const, minPrice: 0, maxPrice: 200000 };

    const found = await service.search(filters);

    expect(events.upcomingQueries).toEqual([new Date(NOW)]);
    expect(events.filterQueries).toEqual([filters]);
    expect(found).toEqual([upcoming]);
  });
});
