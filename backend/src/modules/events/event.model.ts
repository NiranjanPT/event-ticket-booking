import { model, Schema } from 'mongoose';
import { type Category, EVENT_CATEGORIES } from './event.repository';

export interface EventFields {
  code: string;
  name: string;
  venue: string;
  category: Category;
  startsAt: Date;
  priceInPaise: number;
  seatsAvailable: number;
  // Set by Mongoose through the timestamps option, never by callers.
  createdAt: Date;
  updatedAt: Date;
}

// The same rule as the API (an integer, at least 0), so a write that bypasses it can't store
// a fractional price or a negative seat count either.
const nonNegativeInteger = {
  type: Number,
  required: true,
  min: 0,
  validate: { validator: Number.isInteger, message: '{PATH} must be an integer' },
};

const eventSchema = new Schema<EventFields>(
  {
    // The unique index is what makes duplicate codes impossible, even when two creates arrive at once.
    // trim + uppercase repeat the zod normalisation for writes that bypass the API (seed, factories);
    // name and venue are trimmed for the same reason.
    code: { type: String, required: true, unique: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    venue: { type: String, required: true, trim: true },
    category: { type: String, required: true, enum: EVENT_CATEGORIES },
    startsAt: { type: Date, required: true },
    priceInPaise: nonNegativeInteger,
    seatsAvailable: nonNegativeInteger,
  },
  { timestamps: true },
);

export const EventModel = model<EventFields>('Event', eventSchema);
