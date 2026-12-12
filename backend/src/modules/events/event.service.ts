import type { Event, EventRepository, NewEvent } from './event.repository';

export interface EventServiceDeps {
  events: EventRepository;
}

export class EventService {
  constructor(private readonly deps: EventServiceDeps) {}

  create(newEvent: NewEvent): Promise<Event> {
    return this.deps.events.create(newEvent);
  }
}
