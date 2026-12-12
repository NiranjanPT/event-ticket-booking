import type { Clock } from '../../shared/clock';
import { ConflictError, NotFoundError, ValidationError } from '../../shared/errors';
import type { EventRepository } from '../events/event.repository';
import type { Booking, BookingRepository } from './booking.repository';
import { INVALID_TICKET_COUNT, TICKETS_RULE } from './booking.schemas';

export interface BookingServiceDeps {
  events: EventRepository;
  bookings: BookingRepository;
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

export class BookingService {
  constructor(private readonly deps: BookingServiceDeps) {}

  async book({ userId, eventId, tickets }: BookingRequest): Promise<Booking> {
    assertValidTicketCount(tickets);
    const event = await this.deps.events.findById(eventId);
    if (!event) {
      throw new NotFoundError('EVENT_NOT_FOUND', 'Event not found');
    }
    // BR-3. Starting exactly now counts as started (SPEC section 1), hence <=.
    if (event.startsAt.getTime() <= this.deps.clock.now().getTime()) {
      throw new ConflictError('EVENT_ALREADY_STARTED', 'Event has already started');
    }
    if (event.seatsAvailable < tickets) {
      throw new ConflictError('NOT_ENOUGH_SEATS', 'Not enough seats available');
    }
    await this.deps.events.saveSeatsAvailable(eventId, event.seatsAvailable - tickets);
    return this.deps.bookings.create({
      userId,
      event: {
        id: event.id,
        code: event.code,
        name: event.name,
        venue: event.venue,
        startsAt: event.startsAt,
      },
      tickets,
      unitPriceInPaise: event.priceInPaise,
      totalPriceInPaise: event.priceInPaise * tickets,
      status: 'confirmed',
      bookedAt: this.deps.clock.now(),
    });
  }
}
