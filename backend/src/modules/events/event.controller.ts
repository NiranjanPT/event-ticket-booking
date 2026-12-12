import type { Request, Response } from 'express';
import { parseOrThrow } from '../../shared/validation';
import { INVALID_SEAT_COUNT } from './event-rules';
import {
  addSeatsBodySchema,
  createEventBodySchema,
  searchEventsQuerySchema,
  updateEventBodySchema,
} from './event.schemas';
import type { EventService } from './event.service';

// Translates HTTP to service calls and back; no business rules live here (D4).
export class EventController {
  constructor(private readonly eventService: EventService) {}

  // Arrow properties keep `this` bound when Express calls the handler on its own.
  list = async (_req: Request, res: Response): Promise<void> => {
    const events = await this.eventService.listUpcoming();
    res.status(200).json(events);
  };

  search = async (req: Request, res: Response): Promise<void> => {
    const filters = parseOrThrow(searchEventsQuerySchema, req.query);
    const events = await this.eventService.search(filters);
    res.status(200).json(events);
  };

  create = async (req: Request, res: Response): Promise<void> => {
    const body = parseOrThrow(createEventBodySchema, req.body);
    const event = await this.eventService.create(body);
    res.status(201).json(event);
  };

  update = async (req: Request<{ id: string }>, res: Response): Promise<void> => {
    const changes = parseOrThrow(updateEventBodySchema, req.body);
    const event = await this.eventService.update(req.params.id, changes);
    res.status(200).json(event);
  };

  delete = async (req: Request<{ id: string }>, res: Response): Promise<void> => {
    await this.eventService.delete(req.params.id);
    res.status(204).end();
  };

  addSeats = async (req: Request<{ id: string }>, res: Response): Promise<void> => {
    const { seats } = parseOrThrow(addSeatsBodySchema, req.body, INVALID_SEAT_COUNT);
    const event = await this.eventService.addSeats(req.params.id, seats);
    res.status(200).json(event);
  };
}
