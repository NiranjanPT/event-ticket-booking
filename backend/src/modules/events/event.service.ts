import type { Clock } from '../../shared/clock';
import { NotFoundError, ValidationError } from '../../shared/errors';
import type {
  Event,
  EventChanges,
  EventFilters,
  EventRepository,
  NewEvent,
} from './event.repository';

export interface EventServiceDeps {
  events: EventRepository;
  clock: Clock;
}

export class EventService {
  constructor(private readonly deps: EventServiceDeps) {}

  async create(newEvent: NewEvent): Promise<Event> {
    this.assertInFuture(newEvent.startsAt);
    return this.deps.events.create(newEvent);
  }

  listUpcoming(): Promise<Event[]> {
    return this.deps.events.findUpcoming(this.deps.clock.now());
  }

  search(filters: EventFilters): Promise<Event[]> {
    return this.deps.events.findUpcoming(this.deps.clock.now(), filters);
  }

  // Only a new startsAt is checked: an event that has started can still be edited (A-4).
  // The check runs before the lookup, so a bad startsAt is a 400 even for an unknown id.
  async update(id: string, changes: EventChanges): Promise<Event> {
    if (changes.startsAt) {
      this.assertInFuture(changes.startsAt);
    }
    const updated = await this.deps.events.update(id, changes);
    if (!updated) {
      throw new NotFoundError('EVENT_NOT_FOUND', 'Event not found');
    }
    return updated;
  }

  async addSeats(id: string, seats: number): Promise<Event> {
    const updated = await this.deps.events.addSeats(id, seats, this.deps.clock.now());
    if (!updated) {
      throw new NotFoundError('EVENT_NOT_FOUND', 'Event not found');
    }
    return updated;
  }

  // An event that has already started could never be booked (A-3). Starting exactly now counts
  // as started (SPEC section 1), hence <=.
  private assertInFuture(startsAt: Date): void {
    if (startsAt.getTime() <= this.deps.clock.now().getTime()) {
      throw new ValidationError('VALIDATION_ERROR', 'Request validation failed', {
        startsAt: 'must be in the future',
      });
    }
  }
}
