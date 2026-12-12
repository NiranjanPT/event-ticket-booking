import type {
  Event,
  EventChanges,
  EventFilters,
  EventRepository,
  NewEvent,
} from '../../src/modules/events/event.repository';
import type { Transaction } from '../../src/shared/unit-of-work';

// Fixed timestamps, so tests can compare whole events with toEqual.
export const CREATED_AT = new Date('2026-12-01T09:00:00.000Z');
export const UPDATED_AT = new Date('2026-12-01T09:30:00.000Z');

// An EventRepository held in memory, for service unit tests that must not load mongoose (D5).
export class InMemoryEventRepository implements EventRepository {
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

  async findById(id: string): Promise<Event | null> {
    return this.saved.find((event) => event.id === id) ?? null;
  }

  // The same conditions as the Mongo update; the fake has no concurrency to worry about.
  // The transaction each reserveSeats call ran in, so tests can check it was the unit of work's.
  readonly reserveTransactions: (Transaction | undefined)[] = [];

  async reserveSeats(
    id: string,
    tickets: number,
    now: Date,
    tx?: Transaction,
  ): Promise<Event | null> {
    this.reserveTransactions.push(tx);
    const index = this.saved.findIndex(
      (event) => event.id === id && event.seatsAvailable >= tickets && event.startsAt > now,
    );
    if (index === -1) return null;
    const reserved = {
      ...this.saved[index],
      seatsAvailable: this.saved[index].seatsAvailable - tickets,
    };
    this.saved[index] = reserved;
    return reserved;
  }

  // Every addSeats call, with the instant and transaction it was given.
  readonly addSeatsCalls: { id: string; seats: number; now: Date; tx?: Transaction }[] = [];

  // The same conditions as the Mongo update: the event exists and has not started.
  async addSeats(id: string, seats: number, now: Date, tx?: Transaction): Promise<Event | null> {
    this.addSeatsCalls.push({ id, seats, now, tx });
    const index = this.saved.findIndex((event) => event.id === id && event.startsAt > now);
    if (index === -1) return null;
    const added = {
      ...this.saved[index],
      seatsAvailable: this.saved[index].seatsAvailable + seats,
    };
    this.saved[index] = added;
    return added;
  }

  // The transaction each delete ran in.
  readonly deleteTransactions: (Transaction | undefined)[] = [];

  async delete(id: string, tx?: Transaction): Promise<boolean> {
    this.deleteTransactions.push(tx);
    const index = this.saved.findIndex((event) => event.id === id);
    if (index === -1) return false;
    this.saved.splice(index, 1);
    return true;
  }
}
