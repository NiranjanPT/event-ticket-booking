import type { Request, Response } from 'express';

// Translates HTTP to service calls and back; no business rules live here (D4).
export class EventController {
  // Arrow properties keep `this` bound when Express calls the handler on its own.
  list = async (_req: Request, res: Response): Promise<void> => {
    res.status(200).json([]);
  };
}
