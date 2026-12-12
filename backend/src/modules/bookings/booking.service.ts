import type { Clock } from '../../shared/clock';
import type { EventRepository } from '../events/event.repository';
import type { Booking, BookingRepository } from './booking.repository';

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

export class BookingService {
  constructor(private readonly deps: BookingServiceDeps) {}

  async book({ userId, eventId, tickets }: BookingRequest): Promise<Booking> {
    const event = (await this.deps.events.findById(eventId))!;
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
