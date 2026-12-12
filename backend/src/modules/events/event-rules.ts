// The add-seats rule (A-12) and its wording, shared by the controller's body check
// (event.schemas.ts) and the service's guard, so both layers answer a bad count the same way.
// Plain values, free of zod: the service depends on the rule, not on the HTTP validation module.

// The cap keeps seatsAvailable far from unsafe integers: MongoDB applies $inc without the
// model's integer validator.
export const MAX_SEATS_PER_REQUEST = 10_000;

export const INVALID_SEAT_COUNT = {
  code: 'INVALID_SEAT_COUNT',
  message: `Seats must be a whole number from 1 to ${MAX_SEATS_PER_REQUEST}`,
};

export const SEATS_RULE = 'must be an integer of at least 1';
export const SEATS_CAP_RULE = `must be at most ${MAX_SEATS_PER_REQUEST}`;
