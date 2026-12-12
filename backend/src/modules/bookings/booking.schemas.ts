import { z } from 'zod';

// BR-2's wording, shared by the controller's body check and the service's guard so both layers
// answer a bad count the same way.
export const INVALID_TICKET_COUNT = {
  code: 'INVALID_TICKET_COUNT',
  message: 'Tickets must be a whole number of at least 1',
};
export const TICKETS_RULE = 'must be an integer of at least 1';

// A JSON integer only: "2" and 2.5 are rejected rather than coerced, so client bugs surface (A-7).
export const bookTicketsBodySchema = z.object(
  {
    tickets: z.int({ error: TICKETS_RULE }).min(1, { error: TICKETS_RULE }),
  },
  { error: 'must be a JSON object' },
);
