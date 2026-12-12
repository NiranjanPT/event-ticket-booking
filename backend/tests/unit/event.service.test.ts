import { beforeEach, describe, expect, it } from 'vitest';
import type { Event, EventRepository, NewEvent } from '../../src/modules/events/event.repository';
import { EventService } from '../../src/modules/events/event.service';
import { ValidationError } from '../../src/shared/errors';
import { FakeClock } from '../helpers/fake-clock';

const NOW = '2026-12-01T10:00:00.000Z';
const CREATED_AT = new Date('2026-12-01T09:00:00.000Z');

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
  ])('rejects %s with a VALIDATION_ERROR on startsAt and stores nothing', async (_case, startsAt) => {
    const creating = service.create({ ...rockNight, startsAt: new Date(startsAt) });

    await expect(creating).rejects.toThrow(ValidationError);
    await expect(creating).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      details: { startsAt: 'must be in the future' },
    });
    expect(events.saved).toEqual([]);
  });

  it('accepts an event starting 1 ms after now', async () => {
    await service.create({ ...rockNight, startsAt: new Date('2026-12-01T10:00:00.001Z') });

    expect(events.saved).toHaveLength(1);
  });
});
