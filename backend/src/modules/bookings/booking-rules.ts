// BR-2's wording, shared by the controller's body check (booking.schemas.ts) and the service's
// guard, so both layers answer a bad count the same way. Plain values, free of zod: the service
// depends on the rule, not on the HTTP validation module.
export const INVALID_TICKET_COUNT = {
  code: 'INVALID_TICKET_COUNT',
  message: 'Tickets must be a whole number of at least 1',
};

export const TICKETS_RULE = 'must be an integer of at least 1';
