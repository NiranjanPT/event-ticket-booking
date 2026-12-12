import { z } from 'zod';
import { EVENT_CATEGORIES } from './event.repository';

// The add-seats rule's wording (A-12), shared by the controller's body check and the service's
// guard so both layers answer a bad count the same way. The cap keeps seatsAvailable far from
// unsafe integers: MongoDB applies $inc without the model's integer validator.
export const MAX_SEATS_PER_REQUEST = 10_000;
export const INVALID_SEAT_COUNT = {
  code: 'INVALID_SEAT_COUNT',
  message: `Seats must be a whole number from 1 to ${MAX_SEATS_PER_REQUEST}`,
};
export const SEATS_RULE = 'must be an integer of at least 1';
export const SEATS_CAP_RULE = `must be at most ${MAX_SEATS_PER_REQUEST}`;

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

// One query-string value. An empty value (HTML forms send every field) counts as absent. A
// repeated parameter arrives as an array from Express's query parser and is rejected, because
// which of the values the caller meant is unclear.
const queryParam = <Rule extends z.ZodType<unknown, string>>(rule: Rule) =>
  z
    .preprocess(
      (value) => (value === '' ? undefined : value),
      z.string({ error: 'must be given at most once' }).pipe(rule).optional(),
    )
    .optional();

// The cap keeps the regex built from the term small (A-14); trimming forgives a stray space.
const searchTerm = () => z.string().trim().max(100, { error: 'must be at most 100 characters' });

// Digits only, so nothing Number() would bend into an integer ("1e3", " 5", "0x10") gets through.
// A longer digit string loses precision as a number, hence the safe-integer check.
const priceInPaise = () =>
  z
    .string()
    .regex(/^\d+$/, { error: 'must be an integer of at least 0' })
    .transform(Number)
    .refine(Number.isSafeInteger, { error: `must be at most ${Number.MAX_SAFE_INTEGER}` });

// The search filters arrive as query-string values. Unknown parameters are stripped.
export const searchEventsQuerySchema = z
  .object({
    name: queryParam(searchTerm()),
    venue: queryParam(searchTerm()),
    category: queryParam(category()),
    // Inclusive bounds on startsAt (A-14).
    from: queryParam(isoDateTime()),
    to: queryParam(isoDateTime()),
    // Inclusive bounds on priceInPaise, in paise like every amount in the API (D6).
    minPrice: queryParam(priceInPaise()),
    maxPrice: queryParam(priceInPaise()),
  })
  .refine(({ from, to }) => !from || !to || from <= to, {
    path: ['from'],
    error: 'must not be after to',
  })
  .refine(
    ({ minPrice, maxPrice }) =>
      minPrice === undefined || maxPrice === undefined || minPrice <= maxPrice,
    { path: ['minPrice'], error: 'must not be more than maxPrice' },
  );

// A JSON integer from 1 to the cap (A-12). zod's own safe-integer bound fires before max for
// values like 2^53, so every too_big issue gets the cap's wording.
export const addSeatsBodySchema = z.object(
  {
    seats: z
      .int({ error: (issue) => (issue.code === 'too_big' ? SEATS_CAP_RULE : SEATS_RULE) })
      .min(1, { error: SEATS_RULE })
      .max(MAX_SEATS_PER_REQUEST, { error: SEATS_CAP_RULE }),
  },
  { error: 'must be a JSON object' },
);
