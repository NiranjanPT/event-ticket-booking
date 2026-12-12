import { z } from 'zod';
import { EVENT_CATEGORIES } from './event.repository';

const requiredText = () =>
  z.string({ error: 'is required' }).trim().min(1, { error: 'is required' });

// A JSON integer only: "100" and 10.5 are rejected rather than coerced, so client bugs surface (SPEC 3.1).
const nonNegativeInteger = () =>
  z
    .int({ error: 'must be an integer of at least 0' })
    .min(0, { error: 'must be an integer of at least 0' });

// Unknown keys are stripped. Whether startsAt is in the future depends on the clock, so the
// service checks that, not this schema (D5).
export const createEventBodySchema = z.object(
  {
    // Uppercased so codes differing only in case count as the same code (A-2).
    code: requiredText().toUpperCase(),
    name: requiredText(),
    venue: requiredText(),
    category: z.enum(EVENT_CATEGORIES, {
      error: `must be one of ${EVENT_CATEGORIES.join(', ')}`,
    }),
    // An offset such as +05:30 is accepted; the Date holds the same instant, stored in UTC.
    startsAt: z.iso
      .datetime({ offset: true, error: 'must be an ISO-8601 date-time' })
      .transform((value) => new Date(value)),
    priceInPaise: nonNegativeInteger(),
    seatsAvailable: nonNegativeInteger(),
  },
  { error: 'must be a JSON object' },
);

// Any subset of the create fields, with the same rules. seatsAvailable is not one of them (D11).
export const updateEventBodySchema = createEventBodySchema.omit({ seatsAvailable: true }).partial();
