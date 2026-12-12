import type { Clock } from '../../shared/clock';
import type { UnitOfWork } from '../../shared/unit-of-work';
import type { ConfirmedBookingCheck } from './confirmed-booking-check';
import { type AppError, ConflictError, NotFoundError, ValidationError } from '../../shared/errors';
import type {
  Event,
  EventChanges,
  EventFilters,
  EventRepository,
  NewEvent,
} from './event.repository';
import {
  INVALID_SEAT_COUNT,
  MAX_SEATS_PER_REQUEST,
  SEATS_CAP_RULE,
  SEATS_RULE,
} from './event.schemas';

export interface EventServiceDeps {
  events: EventRepository;
  clock: Clock;
  confirmedBookings: ConfirmedBookingCheck;
  unitOfWork: UnitOfWork;
}

// A-12: a whole number from 1 to the cap. Number.isInteger is false for strings and null too, so
// a caller that bypasses the types is refused as well.
function assertValidSeatCount(seats: number): void {
  if (!Number.isInteger(seats) || seats < 1) {
    throw new ValidationError(INVALID_SEAT_COUNT.code, INVALID_SEAT_COUNT.message, {
      seats: SEATS_RULE,
    });
  }
  if (seats > MAX_SEATS_PER_REQUEST) {
    throw new ValidationError(INVALID_SEAT_COUNT.code, INVALID_SEAT_COUNT.message, {
      seats: SEATS_CAP_RULE,
    });
  }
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
    assertValidSeatCount(seats);
    const now = this.deps.clock.now();
    // The started check and the increment are one atomic update, like booking (D2).
    const updated = await this.deps.events.addSeats(id, seats, now);
    if (!updated) {
      throw await this.addSeatsRefusalFor(id);
    }
    return updated;
  }

  async delete(id: string): Promise<void> {
    // The check and the delete run in one transaction. A booking always writes the event
    // document, and so does the delete, so a booking that commits after the check makes the
    // delete hit a write conflict; the unit of work then runs again and the check sees it.
    await this.deps.unitOfWork.run(async (tx) => {
      // A-13: confirmed ticket holders must not lose their event. Cancelled bookings don't
      // block the delete; they then show event: null (D10).
      if (await this.deps.confirmedBookings.hasConfirmedBookings(id, tx)) {
        throw new ConflictError('EVENT_HAS_BOOKINGS', 'Event has confirmed bookings');
      }
      const deleted = await this.deps.events.delete(id, tx);
      if (!deleted) {
        throw new NotFoundError('EVENT_NOT_FOUND', 'Event not found');
      }
    });
  }

  // The update matched nothing, so nothing was written. One read picks the error (404 before
  // 409, SPEC section 1); no write depends on it.
  private async addSeatsRefusalFor(id: string): Promise<AppError> {
    const event = await this.deps.events.findById(id);
    if (!event) {
      return new NotFoundError('EVENT_NOT_FOUND', 'Event not found');
    }
    // Seats added to a started event could never be sold (A-9). The event exists, so the
    // update failed on startsAt <= now.
    return new ConflictError('EVENT_ALREADY_STARTED', 'Event has already started');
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
