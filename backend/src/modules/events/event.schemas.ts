import { z } from 'zod';
import { EVENT_CATEGORIES } from './event.repository';

const requiredText = () =>
  z.string({ error: 'is required' }).trim().min(1, { error: 'is required' });

// A JSON integer only: "100" and 10.5 are rejected rather than coerced, so client bugs surface (SPEC 3.1).
const nonNegativeInteger = () =>
  z
    .int({ error: 'must be an integer of at least 0' })
    .min(0, { error: 'must be an integer of at least 0' });

const category = () =>
  z.enum(EVENT_CATEGORIES, { error: `must be one of ${EVENT_CATEGORIES.join(', ')}` });

// An offset such as +05:30 is accepted; the Date holds the same instant, stored in UTC.
const isoDateTime = () =>
  z.iso
    .datetime({ offset: true, error: 'must be an ISO-8601 date-time' })
    .transform((value) => new Date(value));

// Unknown keys are stripped. Whether startsAt is in the future depends on the clock, so the
// service checks that, not this schema (D5).
export const createEventBodySchema = z.object(
  {
    // Uppercased so codes differing only in case count as the same code (A-2).
    code: requiredText().toUpperCase(),
    name: requiredText(),
    venue: requiredText(),
    category: category(),
    startsAt: isoDateTime(),
    priceInPaise: nonNegativeInteger(),
    seatsAvailable: nonNegativeInteger(),
  },
  { error: 'must be a JSON object' },
);

// Any subset of the create fields, with the same rules. Seats change only through add-seats and
// bookings (D11), so a seatsAvailable key is rejected rather than silently dropped like other
// unknown keys: the admin would otherwise think the change was saved.
export const updateEventBodySchema = createEventBodySchema
  .omit({ seatsAvailable: true })
  .partial()
  .extend({
    seatsAvailable: z.never({ error: 'cannot be changed here; use add-seats' }).optional(),
  })
  .refine((changes) => Object.keys(changes).length > 0, {
    error: 'must include at least one field to update',
  });

// The cap keeps the regex built from the term small (A-14); trimming forgives a stray space.
const searchTerm = () =>
  z.string().trim().max(100, { error: 'must be at most 100 characters' }).optional();

// The search filters arrive as query-string values. Unknown parameters are stripped.
export const searchEventsQuerySchema = z
  .object({
    name: searchTerm(),
    venue: searchTerm(),
    category: category().optional(),
    // Inclusive bounds on startsAt (A-14).
    from: isoDateTime().optional(),
    to: isoDateTime().optional(),
  })
  .refine(({ from, to }) => !from || !to || from <= to, {
    path: ['from'],
    error: 'must not be after to',
  });
