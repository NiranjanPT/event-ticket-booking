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

// The service depends on this interface only; the Mongoose implementation is wired in container.ts (D4).
export interface EventRepository {
  create(event: NewEvent): Promise<Event>;
  // Events with startsAt strictly after the given instant (upcoming, SPEC section 1).
  findUpcoming(after: Date): Promise<Event[]>;
  // The updated event, or null when no event has this id.
  update(id: string, changes: EventChanges): Promise<Event | null>;
}
