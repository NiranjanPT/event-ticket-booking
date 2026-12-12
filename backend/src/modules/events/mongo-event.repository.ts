import type { HydratedDocument } from 'mongoose';
import { type EventFields, EventModel } from './event.model';
import type { Event, EventRepository, NewEvent } from './event.repository';

export function toEvent(doc: HydratedDocument<EventFields>): Event {
  return {
    id: doc._id.toString(),
    code: doc.code,
    name: doc.name,
    venue: doc.venue,
    category: doc.category,
    startsAt: doc.startsAt,
    priceInPaise: doc.priceInPaise,
    seatsAvailable: doc.seatsAvailable,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export class MongoEventRepository implements EventRepository {
  async create(newEvent: NewEvent): Promise<Event> {
    return toEvent(await EventModel.create(newEvent));
  }
}
