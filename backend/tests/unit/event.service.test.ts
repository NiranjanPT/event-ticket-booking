import { beforeEach, describe, expect, it } from 'vitest';
import type { Event, EventRepository, NewEvent } from '../../src/modules/events/event.repository';
import { EventService } from '../../src/modules/events/event.service';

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
    service = new EventService({ events });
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
