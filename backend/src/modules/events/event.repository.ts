import type { Transaction } from '../../shared/unit-of-work';

export const EVENT_CATEGORIES = ['concert', 'conference', 'sports', 'theatre'] as const;

export type Category = (typeof EVENT_CATEGORIES)[number];

export interface Event {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: Category;
  startsAt: Date;
  priceInPaise: number;
  seatsAvailable: number;
  createdAt: Date;
  updatedAt: Date;
}

export type NewEvent = Omit<Event, 'id' | 'createdAt' | 'updatedAt'>;

// Seats change only through add-seats, booking and cancellation, never through an edit (D11).
export type EventChanges = Partial<Omit<NewEvent, 'seatsAvailable'>>;

// Search criteria, all optional and combined with AND (A-14). Prices are paise; from/to bound startsAt.
export interface EventFilters {
  name?: string;
  venue?: string;
  category?: Category;
  from?: Date;
  to?: Date;
  minPrice?: number;
  maxPrice?: number;
}

// The service depends on this interface only; the Mongoose implementation is wired in container.ts (D4).
export interface EventRepository {
  create(event: NewEvent): Promise<Event>;
  // Events with startsAt strictly after the given instant (upcoming, SPEC section 1) that match
  // the filters. The list and search share it, so a search with no filters is the list (A-16).
  findUpcoming(after: Date, filters?: EventFilters): Promise<Event[]>;
  // The updated event, or null when no event has this id.
  update(id: string, changes: EventChanges): Promise<Event | null>;
  // The event, or null when no event has this id.
  findById(id: string): Promise<Event | null>;
  // Takes the seats only if the event exists, has at least that many left and starts after now,
  // all in one atomic update (D2). Returns the updated event, or null when any condition fails.
  reserveSeats(id: string, tickets: number, now: Date, tx?: Transaction): Promise<Event | null>;
  // Adds the seats only if the event exists and starts after now, in one atomic update. Returns
  // the updated event, or null when either condition fails.
  addSeats(id: string, seats: number, now: Date, tx?: Transaction): Promise<Event | null>;
  // True when an event with this id was deleted, false when there was none.
  delete(id: string, tx?: Transaction): Promise<boolean>;
}
