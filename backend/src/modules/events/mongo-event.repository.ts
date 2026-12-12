import { type HydratedDocument, isObjectIdOrHexString } from 'mongoose';
import { ConflictError } from '../../shared/errors';
import { isDuplicateKeyError } from '../../shared/mongo-errors';
import { type EventFields, EventModel } from './event.model';
import type { Event, EventChanges, EventRepository, NewEvent } from './event.repository';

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

// The unique index on code decides, not a lookup first: two simultaneous creates or edits can't
// both pass it. The mapping lives here because only the repository knows MongoDB error codes (D5).
function toCodeConflict(error: unknown): unknown {
  return isDuplicateKeyError(error)
    ? new ConflictError('EVENT_CODE_TAKEN', 'Event code is already in use')
    : error;
}

export class MongoEventRepository implements EventRepository {
  async create(newEvent: NewEvent): Promise<Event> {
    try {
      return toEvent(await EventModel.create(newEvent));
    } catch (error) {
      throw toCodeConflict(error);
    }
  }

  async findUpcoming(after: Date): Promise<Event[]> {
    // _id breaks ties, so events starting at the same time always come back in one order (A-28).
    const docs = await EventModel.find({ startsAt: { $gt: after } }).sort({ startsAt: 1, _id: 1 });
    return docs.map(toEvent);
  }

  async update(id: string, changes: EventChanges): Promise<Event | null> {
    // A malformed id can match no event; checking first avoids Mongoose's CastError (A-22).
    if (!isObjectIdOrHexString(id)) return null;
    try {
      // Mongoose skips the model validators on updates unless runValidators is set.
      const doc = await EventModel.findByIdAndUpdate(id, changes, {
        returnDocument: 'after',
        runValidators: true,
      });
      return doc ? toEvent(doc) : null;
    } catch (error) {
      throw toCodeConflict(error);
    }
  }
}
