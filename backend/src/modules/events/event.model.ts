import { model, Schema } from 'mongoose';
import type { Category } from './event.repository';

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

const eventSchema = new Schema<EventFields>(
  {
    // trim + uppercase repeat the zod normalisation for writes that bypass the API (seed, factories).
    code: { type: String, required: true, trim: true, uppercase: true },
    name: { type: String, required: true },
    venue: { type: String, required: true },
    category: { type: String, required: true },
    startsAt: { type: Date, required: true },
    priceInPaise: { type: Number, required: true },
    seatsAvailable: { type: Number, required: true },
  },
  { timestamps: true },
);

export const EventModel = model<EventFields>('Event', eventSchema);
