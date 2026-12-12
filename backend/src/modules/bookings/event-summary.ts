import type { Event } from '../events/event.repository';
import type { EventSummary } from './booking.repository';

// What a booking shows of its event (SPEC 3.2). Shared by the service, which holds the event it
// just updated, and the Mongo repository, which reads it back for a list.
export function toEventSummary(event: Event): EventSummary {
  return {
    id: event.id,
    code: event.code,
    name: event.name,
    venue: event.venue,
    startsAt: event.startsAt,
  };
}
