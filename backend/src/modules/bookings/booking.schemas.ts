import { z } from 'zod';
import { TICKETS_RULE } from './booking-rules';

// A JSON integer only: "2" and 2.5 are rejected rather than coerced, so client bugs surface (A-7).
export const bookTicketsBodySchema = z.object(
  {
    tickets: z.int({ error: TICKETS_RULE }).min(1, { error: TICKETS_RULE }),
  },
  { error: 'must be a JSON object' },
);
