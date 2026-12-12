import type { Request, Response } from 'express';
import type { EventService } from './event.service';

// Translates HTTP to service calls and back; no business rules live here (D4).
export class EventController {
  constructor(private readonly eventService: EventService) {}

  // Arrow properties keep `this` bound when Express calls the handler on its own.
  list = async (_req: Request, res: Response): Promise<void> => {
    res.status(200).json([]);
  };

  create = async (req: Request, res: Response): Promise<void> => {
    const { code, name, venue, category, startsAt, priceInPaise, seatsAvailable } = req.body;
    const event = await this.eventService.create({
      code,
      name,
      venue,
      category,
      startsAt,
      priceInPaise,
      seatsAvailable,
    });
    res.status(201).json(event);
  };
}
