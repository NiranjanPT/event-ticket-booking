import type { Clock } from '../../shared/clock';
import { type AppError, ConflictError, NotFoundError, ValidationError } from '../../shared/errors';
import type { EventRepository } from '../events/event.repository';
import type { Booking, BookingRepository } from './booking.repository';
import { toEventSummary } from './event-summary';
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

export interface CancelRequest {
  userId: string;
  bookingId: string;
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

  async cancel({ userId, bookingId }: CancelRequest): Promise<Booking> {
    // Read once, outside the unit of work, so a retried attempt uses the same instant.
    const now = this.deps.clock.now();
    // Cancelling and returning the seats commit together or not at all (BR-5): when the event
    // refuses the seats, the throw rolls back the booking's update as well.
    return this.deps.unitOfWork.run(async (tx) => {
      const record = await this.deps.bookings.cancel(bookingId, userId, now, tx);
      if (!record) {
        throw await this.cancelRefusalFor(bookingId, userId);
      }
      // The tickets go back to the event's seats, only while it has not started. The booking
      // exists and is confirmed, so its event exists too: deleting an event with confirmed
      // bookings is refused (A-13). A null update therefore means the event has started.
      const event = await this.deps.events.addSeats(record.eventId, record.tickets, now, tx);
      if (!event) {
        throw new ConflictError('EVENT_ALREADY_STARTED', 'Event has already started');
      }
      const { eventId: _eventId, ...booking } = record;
      return { ...booking, event: toEventSummary(event) };
    });
  }

  // The update matched nothing, so nothing was written. One read picks the error, in the order of
  // A-23. It only explains the refusal; no write ever depends on it.
  private async cancelRefusalFor(bookingId: string, userId: string): Promise<AppError> {
    const owned = await this.deps.bookings.findOwned(bookingId, userId);
    if (!owned) {
      // Another user's booking is reported as missing, so its id is never confirmed (A-10).
      return new NotFoundError('BOOKING_NOT_FOUND', 'Booking not found');
    }
    // The caller owns it, so the update failed because it is no longer confirmed (A-11).
    return new ConflictError('ALREADY_CANCELLED', 'Booking is already cancelled');
  }

  // The caller's own bookings only: the user id comes from the token, never from the request.
  listMine(userId: string): Promise<Booking[]> {
    return this.deps.bookings.findByUser(userId);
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
