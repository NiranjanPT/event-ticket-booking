import type { Clock } from '../../shared/clock';
import { type AppError, ConflictError, NotFoundError, ValidationError } from '../../shared/errors';
import type { Event, EventRepository } from '../events/event.repository';
import type { Booking, BookingRepository, EventSummary } from './booking.repository';
import type { UnitOfWork } from '../../shared/unit-of-work';
import { INVALID_TICKET_COUNT, TICKETS_RULE } from './booking.schemas';

export interface BookingServiceDeps {
  events: EventRepository;
  bookings: BookingRepository;
  unitOfWork: UnitOfWork;
  clock: Clock;
}

export interface BookingRequest {
  userId: string;
  eventId: string;
  tickets: number;
}

// BR-2: a whole number of at least 1. Number.isInteger is false for strings and null too, so a
// caller that bypasses the types is refused as well.
function assertValidTicketCount(tickets: number): void {
  if (!Number.isInteger(tickets) || tickets < 1) {
    throw new ValidationError(INVALID_TICKET_COUNT.code, INVALID_TICKET_COUNT.message, {
      tickets: TICKETS_RULE,
    });
  }
}

// What the booking shows of its event (SPEC 3.2).
function toEventSummary(event: Event): EventSummary {
  return {
    id: event.id,
    code: event.code,
    name: event.name,
    venue: event.venue,
    startsAt: event.startsAt,
  };
}

export class BookingService {
  constructor(private readonly deps: BookingServiceDeps) {}

  async book({ userId, eventId, tickets }: BookingRequest): Promise<Booking> {
    assertValidTicketCount(tickets);
    // Read once, outside the unit of work, so a retried attempt uses the same instant.
    const now = this.deps.clock.now();
    // Taking the seats and storing the booking commit together or not at all (BR-4): if the
    // insert fails, the transaction gives the seats back.
    return this.deps.unitOfWork.run(async (tx) => {
      // Checking and taking the seats is one atomic update, never a read followed by a write
      // (D2): with a separate read, concurrent requests all see the same seats and oversell.
      const event = await this.deps.events.reserveSeats(eventId, tickets, now, tx);
      if (!event) {
        // Throwing aborts the transaction, which has written nothing.
        throw await this.refusalFor(eventId, now);
      }
      return this.deps.bookings.create(
        {
          userId,
          event: toEventSummary(event),
          tickets,
          // From the document the update returned: the price when the seats were taken (BR-4).
          unitPriceInPaise: event.priceInPaise,
          totalPriceInPaise: event.priceInPaise * tickets,
          status: 'confirmed',
          bookedAt: now,
        },
        tx,
      );
    });
  }

  // The update matched nothing, so nothing was written. One read picks the error, in the order of
  // A-23. It only explains the refusal; no write ever depends on it.
  private async refusalFor(eventId: string, now: Date): Promise<AppError> {
    const event = await this.deps.events.findById(eventId);
    if (!event) {
      return new NotFoundError('EVENT_NOT_FOUND', 'Event not found');
    }
    // BR-3. Starting exactly now counts as started (SPEC section 1), hence <=.
    if (event.startsAt.getTime() <= now.getTime()) {
      return new ConflictError('EVENT_ALREADY_STARTED', 'Event has already started');
    }
    return new ConflictError('NOT_ENOUGH_SEATS', 'Not enough seats available');
  }
}
