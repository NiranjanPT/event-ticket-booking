import { z } from 'zod';

export const bookTicketsBodySchema = z.object(
  {
    tickets: z.number(),
  },
  { error: 'must be a JSON object' },
);
