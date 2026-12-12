import { type HydratedDocument, isObjectIdOrHexString, type QueryFilter } from 'mongoose';
import { escapeRegex } from '../../shared/escape-regex';
import { ConflictError } from '../../shared/errors';
import { isDuplicateKeyError } from '../../shared/mongo-errors';
import { sessionOf } from '../../shared/mongo-unit-of-work';
import type { Transaction } from '../../shared/unit-of-work';
import { type EventFields, EventModel } from './event.model';
import type {
  Event,
  EventChanges,
  EventFilters,
  EventRepository,
  NewEvent,
} from './event.repository';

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

// A case-insensitive partial match on the literal term, never on a pattern the user wrote.
function containsText(term: string) {
  return { $regex: escapeRegex(term), $options: 'i' };
}

// Every filter that was given narrows the query further (AND, A-14).
function toQuery(after: Date, filters: EventFilters): QueryFilter<EventFields> {
  // Upcoming only, even when the from/to range reaches into the past (A-15).
  const startsAt: { $gt: Date; $gte?: Date; $lte?: Date } = { $gt: after };
  if (filters.from) startsAt.$gte = filters.from;
  if (filters.to) startsAt.$lte = filters.to;

  const query: QueryFilter<EventFields> = { startsAt };
  if (filters.name) query.name = containsText(filters.name);
  if (filters.venue) query.venue = containsText(filters.venue);
  if (filters.category) query.category = filters.category;

  // Compared with undefined, not truthiness: a minPrice of 0 is a real bound.
  const price: { $gte?: number; $lte?: number } = {};
  if (filters.minPrice !== undefined) price.$gte = filters.minPrice;
  if (filters.maxPrice !== undefined) price.$lte = filters.maxPrice;
  if (Object.keys(price).length > 0) query.priceInPaise = price;
  return query;
}

export class MongoEventRepository implements EventRepository {
  async create(newEvent: NewEvent): Promise<Event> {
    try {
      return toEvent(await EventModel.create(newEvent));
    } catch (error) {
      throw toCodeConflict(error);
    }
  }

  async findUpcoming(after: Date, filters: EventFilters = {}): Promise<Event[]> {
    // _id breaks ties, so events starting at the same time always come back in one order (A-28).
    const docs = await EventModel.find(toQuery(after, filters)).sort({ startsAt: 1, _id: 1 });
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

  async findById(id: string): Promise<Event | null> {
    // A malformed id can match no event (A-22).
    if (!isObjectIdOrHexString(id)) return null;
    const doc = await EventModel.findById(id);
    return doc ? toEvent(doc) : null;
  }

  async reserveSeats(
    id: string,
    tickets: number,
    now: Date,
    tx?: Transaction,
  ): Promise<Event | null> {
    if (!isObjectIdOrHexString(id)) return null;
    // The conditions and the decrement are one operation on one document, so MongoDB applies
    // concurrent bookings one after another: once the seats run out, the filter matches nothing.
    const doc = await EventModel.findOneAndUpdate(
      { _id: id, seatsAvailable: { $gte: tickets }, startsAt: { $gt: now } },
      { $inc: { seatsAvailable: -tickets } },
      { returnDocument: 'after', session: sessionOf(tx) },
    );
    return doc ? toEvent(doc) : null;
  }

  async addSeats(id: string, seats: number, now: Date, tx?: Transaction): Promise<Event | null> {
    if (!isObjectIdOrHexString(id)) return null;
    // $inc on the stored value, never a read followed by a write, so concurrent additions all count.
    // Mongoose runs no model validators on $inc: the callers' seat rules are the guard.
    const doc = await EventModel.findOneAndUpdate(
      { _id: id, startsAt: { $gt: now } },
      { $inc: { seatsAvailable: seats } },
      { returnDocument: 'after', session: sessionOf(tx) },
    );
    return doc ? toEvent(doc) : null;
  }

  async delete(id: string, tx?: Transaction): Promise<boolean> {
    // A malformed id can match no event (A-22).
    if (!isObjectIdOrHexString(id)) return false;
    const result = await EventModel.deleteOne({ _id: id }, { session: sessionOf(tx) });
    return result.deletedCount === 1;
  }
}
