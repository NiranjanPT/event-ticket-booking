import { beforeEach, describe, expect, it } from 'vitest';
import type {
  Booking,
  BookingRecord,
  BookingRepository,
  NewBooking,
} from '../../src/modules/bookings/booking.repository';
import { BookingService } from '../../src/modules/bookings/booking.service';
import type { Event, NewEvent } from '../../src/modules/events/event.repository';
import type { Transaction } from '../../src/shared/unit-of-work';
import { ConflictError, NotFoundError, ValidationError } from '../../src/shared/errors';
import { FakeClock } from '../helpers/fake-clock';
import { FAKE_TX, FakeUnitOfWork } from '../helpers/fake-unit-of-work';
import { InMemoryEventRepository } from '../helpers/in-memory-event.repository';

const NOW = '2026-12-01T10:00:00.000Z';

// Keeps every booking it was asked to store, so tests can check exactly what was saved (or that nothing was).
class InMemoryBookingRepository implements BookingRepository {
  readonly saved: NewBooking[] = [];
  // The transaction each create ran in.
  readonly transactions: (Transaction | undefined)[] = [];
  // Every booking as stored, with its owner, so cancel can change it.
  readonly records: (BookingRecord & { userId: string })[] = [];
  // The transaction each cancel ran in.
  readonly cancelTransactions: (Transaction | undefined)[] = [];

  async create(booking: NewBooking, tx?: Transaction): Promise<Booking> {
    this.transactions.push(tx);
    this.saved.push(booking);
    const { userId, event, ...stored } = booking;
    const id = `booking-${this.saved.length}`;
    this.records.push({ id, userId, eventId: event.id, ...stored, cancelledAt: null });
    return { id, event, ...stored, cancelledAt: null };
  }

  // Filtering, sorting and the event summary are the Mongo query's job (integration tests).
  async findByUser(): Promise<Booking[]> {
    return [];
  }

  // The same conditions as the Mongo update: this owner's booking, still confirmed.
  async cancel(
    id: string,
    userId: string,
    at: Date,
    tx?: Transaction,
  ): Promise<BookingRecord | null> {
    this.cancelTransactions.push(tx);
    const record = this.records.find(
      (stored) => stored.id === id && stored.userId === userId && stored.status === 'confirmed',
    );
    if (!record) return null;
    record.status = 'cancelled';
    record.cancelledAt = at;
    const { userId: _owner, ...cancelled } = record;
    return { ...cancelled };
  }

  async findOwned(id: string, userId: string): Promise<BookingRecord | null> {
    const record = this.records.find((stored) => stored.id === id && stored.userId === userId);
    if (!record) return null;
    const { userId: _owner, ...owned } = record;
    return { ...owned };
  }
}

const rockNight: NewEvent = {
  code: 'ROCK24',
  name: 'Rock Night',
  venue: 'NSCI Dome, Mumbai',
  category: 'concert',
  startsAt: new Date('2026-12-24T14:30:00.000Z'),
  priceInPaise: 149900,
  seatsAvailable: 5,
};

let events: InMemoryEventRepository;
let bookings: InMemoryBookingRepository;
let unitOfWork: FakeUnitOfWork;
let clock: FakeClock;
let service: BookingService;

beforeEach(() => {
  events = new InMemoryEventRepository();
  bookings = new InMemoryBookingRepository();
  unitOfWork = new FakeUnitOfWork();
  clock = new FakeClock(NOW);
  service = new BookingService({ events, bookings, unitOfWork, clock });
});

function givenEvent(overrides: Partial<NewEvent> = {}): Promise<Event> {
  return events.create({ ...rockNight, ...overrides });
}

function seatsOf(event: Event): number | undefined {
  return events.saved.find((saved) => saved.id === event.id)?.seatsAvailable;
}

// What a booking shows of its event (SPEC 3.2).
function summaryOf(event: Event) {
  return {
    id: event.id,
    code: event.code,
    name: event.name,
    venue: event.venue,
    startsAt: event.startsAt,
  };
}

describe('BookingService.book', () => {
  it('stores a confirmed booking priced at the event price and takes the seats', async () => {
    const event = await givenEvent();

    const booking = await service.book({ userId: 'user-1', eventId: event.id, tickets: 3 });

    expect(bookings.saved).toEqual([
      {
        userId: 'user-1',
        event: summaryOf(event),
        tickets: 3,
        unitPriceInPaise: 149900,
        totalPriceInPaise: 449700,
        status: 'confirmed',
        bookedAt: new Date(NOW),
      },
    ]);
    expect(booking).toEqual({
      id: 'booking-1',
      event: summaryOf(event),
      tickets: 3,
      unitPriceInPaise: 149900,
      totalPriceInPaise: 449700,
      status: 'confirmed',
      bookedAt: new Date(NOW),
      cancelledAt: null,
    });
    expect(seatsOf(event)).toBe(2);
  });

  // A caller that bypasses the types (a cast, or plain JavaScript) is refused too, hence the casts.
  it.each<[string, unknown]>([
    ['0', 0],
    ['-1', -1],
    ['2.5', 2.5],
    ['the string "2"', '2'],
    ['null', null],
    ['undefined', undefined],
  ])('rejects %s tickets with INVALID_TICKET_COUNT and changes nothing', async (_case, tickets) => {
    const event = await givenEvent();

    const booking = service.book({
      userId: 'user-1',
      eventId: event.id,
      tickets: tickets as number,
    });

    await expect(booking).rejects.toThrow(ValidationError);
    await expect(booking).rejects.toMatchObject({ code: 'INVALID_TICKET_COUNT' });
    expect(seatsOf(event)).toBe(5);
    expect(bookings.saved).toEqual([]);
  });

  it('throws EVENT_NOT_FOUND for an unknown event and stores nothing', async () => {
    const booking = service.book({ userId: 'user-1', eventId: 'missing', tickets: 1 });

    await expect(booking).rejects.toThrow(NotFoundError);
    await expect(booking).rejects.toMatchObject({ code: 'EVENT_NOT_FOUND' });
    expect(bookings.saved).toEqual([]);
  });

  // Starting exactly now counts as started (SPEC section 1).
  it.each([
    ['exactly now', NOW],
    ['1 ms before now', '2026-12-01T09:59:59.999Z'],
  ])(
    'throws EVENT_ALREADY_STARTED for an event starting %s and changes nothing',
    async (_case, startsAt) => {
      const event = await givenEvent({ startsAt: new Date(startsAt) });

      const booking = service.book({ userId: 'user-1', eventId: event.id, tickets: 1 });

      await expect(booking).rejects.toThrow(ConflictError);
      await expect(booking).rejects.toMatchObject({ code: 'EVENT_ALREADY_STARTED' });
      expect(seatsOf(event)).toBe(5);
      expect(bookings.saved).toEqual([]);
    },
  );

  it.each([
    ['6 tickets for 5 seats', 5, 6],
    ['1 ticket for a sold-out event', 0, 1],
  ])(
    'throws NOT_ENOUGH_SEATS for %s and changes nothing',
    async (_case, seatsAvailable, tickets) => {
      const event = await givenEvent({ seatsAvailable });

      const booking = service.book({ userId: 'user-1', eventId: event.id, tickets });

      await expect(booking).rejects.toThrow(ConflictError);
      await expect(booking).rejects.toMatchObject({ code: 'NOT_ENOUGH_SEATS' });
      expect(seatsOf(event)).toBe(seatsAvailable);
      expect(bookings.saved).toEqual([]);
    },
  );

  it('books every remaining seat', async () => {
    const event = await givenEvent({ seatsAvailable: 5 });

    await service.book({ userId: 'user-1', eventId: event.id, tickets: 5 });

    expect(seatsOf(event)).toBe(0);
    expect(bookings.saved).toHaveLength(1);
  });

  // A-23: when several rules fail at once, "started" is reported before "not enough seats".
  it('reports EVENT_ALREADY_STARTED before NOT_ENOUGH_SEATS', async () => {
    const event = await givenEvent({ startsAt: new Date(NOW), seatsAvailable: 0 });

    const booking = service.book({ userId: 'user-1', eventId: event.id, tickets: 1 });

    await expect(booking).rejects.toMatchObject({ code: 'EVENT_ALREADY_STARTED' });
  });

  // BR-4: both writes must commit together or not at all, so both run in the same transaction.
  it('takes the seats and stores the booking in one unit of work', async () => {
    const event = await givenEvent();

    await service.book({ userId: 'user-1', eventId: event.id, tickets: 1 });

    expect(unitOfWork.runs).toBe(1);
    expect(events.reserveTransactions).toEqual([FAKE_TX]);
    expect(bookings.transactions).toEqual([FAKE_TX]);
  });
});

describe('BookingService.cancel', () => {
  const LATER = '2026-12-02T10:00:00.000Z';

  it("marks the booking cancelled at the clock's now, returns it and gives the seats back", async () => {
    const event = await givenEvent({ seatsAvailable: 5 });
    const booked = await service.book({ userId: 'user-1', eventId: event.id, tickets: 2 });
    clock.set(LATER);

    const cancelled = await service.cancel({ userId: 'user-1', bookingId: booked.id });

    expect(cancelled).toEqual({ ...booked, status: 'cancelled', cancelledAt: new Date(LATER) });
    expect(seatsOf(event)).toBe(5);
  });

  // A-10: another user's booking is reported as missing, so its id is never confirmed.
  it.each([
    ['an unknown booking', 'user-1', 'missing'],
    ["another user's booking", 'user-2', 'booking-1'],
  ])('throws BOOKING_NOT_FOUND for %s and keeps the seats', async (_case, userId, bookingId) => {
    const event = await givenEvent({ seatsAvailable: 5 });
    await service.book({ userId: 'user-1', eventId: event.id, tickets: 2 });

    const cancelling = service.cancel({ userId, bookingId });

    await expect(cancelling).rejects.toThrow(NotFoundError);
    await expect(cancelling).rejects.toMatchObject({
      code: 'BOOKING_NOT_FOUND',
      message: 'Booking not found',
    });
    expect(seatsOf(event)).toBe(3);
    expect(bookings.records[0].status).toBe('confirmed');
  });

  // A-11: the second cancel matches nothing and must not give the seats back again.
  it('throws ALREADY_CANCELLED for a second cancel and gives the seats back only once', async () => {
    const event = await givenEvent({ seatsAvailable: 5 });
    const booked = await service.book({ userId: 'user-1', eventId: event.id, tickets: 2 });
    await service.cancel({ userId: 'user-1', bookingId: booked.id });

    const again = service.cancel({ userId: 'user-1', bookingId: booked.id });

    await expect(again).rejects.toThrow(ConflictError);
    await expect(again).rejects.toMatchObject({
      code: 'ALREADY_CANCELLED',
      message: 'Booking is already cancelled',
    });
    expect(seatsOf(event)).toBe(5);
  });

  // A-23: "not found" comes before "already cancelled", so another user's cancelled booking is 404.
  it("throws BOOKING_NOT_FOUND for another user's cancelled booking", async () => {
    const event = await givenEvent();
    const booked = await service.book({ userId: 'user-1', eventId: event.id, tickets: 2 });
    await service.cancel({ userId: 'user-1', bookingId: booked.id });

    const cancelling = service.cancel({ userId: 'user-2', bookingId: booked.id });

    await expect(cancelling).rejects.toMatchObject({ code: 'BOOKING_NOT_FOUND' });
  });

  // BR-5: no cancelling once the event has started; starting exactly now counts as started.
  it.each([
    ['exactly at its start', '2026-12-24T14:30:00.000Z'],
    ['1 ms after its start', '2026-12-24T14:30:00.001Z'],
  ])('throws EVENT_ALREADY_STARTED when cancelling %s and keeps the seats', async (_case, now) => {
    const event = await givenEvent({ seatsAvailable: 5 });
    const booked = await service.book({ userId: 'user-1', eventId: event.id, tickets: 2 });
    clock.set(now);

    const cancelling = service.cancel({ userId: 'user-1', bookingId: booked.id });

    await expect(cancelling).rejects.toThrow(ConflictError);
    await expect(cancelling).rejects.toMatchObject({
      code: 'EVENT_ALREADY_STARTED',
      message: 'Event has already started',
    });
    expect(seatsOf(event)).toBe(3);
  });

  // A-23: "already cancelled" comes before "started".
  it('throws ALREADY_CANCELLED for a cancelled booking whose event has started', async () => {
    const event = await givenEvent();
    const booked = await service.book({ userId: 'user-1', eventId: event.id, tickets: 2 });
    await service.cancel({ userId: 'user-1', bookingId: booked.id });
    clock.set('2026-12-24T14:30:00.000Z');

    const again = service.cancel({ userId: 'user-1', bookingId: booked.id });

    await expect(again).rejects.toMatchObject({ code: 'ALREADY_CANCELLED' });
  });

  // BR-5: cancelling and returning the seats commit together or not at all, so both writes run
  // in the same transaction. Rolling back is the Mongo adapter's job (integration tests).
  it('cancels the booking and gives the seats back in one unit of work', async () => {
    const event = await givenEvent();
    const booked = await service.book({ userId: 'user-1', eventId: event.id, tickets: 2 });
    const runsBefore = unitOfWork.runs;

    await service.cancel({ userId: 'user-1', bookingId: booked.id });

    expect(unitOfWork.runs - runsBefore).toBe(1);
    expect(bookings.cancelTransactions).toEqual([FAKE_TX]);
    expect(events.addSeatsCalls.map((call) => call.tx)).toEqual([FAKE_TX]);
  });
});
