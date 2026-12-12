import type { Request, Response } from 'express';
import { parseOrThrow } from '../../shared/validation';
import { authenticatedUser } from '../auth/auth.middleware';
import { INVALID_TICKET_COUNT } from './booking-rules';
import { bookTicketsBodySchema } from './booking.schemas';
import type { BookingService } from './booking.service';

// Translates HTTP to service calls and back; no business rules live here (D4).
export class BookingController {
  constructor(private readonly bookingService: BookingService) {}

  // Arrow properties keep `this` bound when Express calls the handler on its own.
  book = async (req: Request<{ id: string }>, res: Response): Promise<void> => {
    const caller = authenticatedUser(req);
    const { tickets } = parseOrThrow(bookTicketsBodySchema, req.body, INVALID_TICKET_COUNT);
    const booking = await this.bookingService.book({
      userId: caller.id,
      eventId: req.params.id,
      tickets,
    });
    res.status(201).json(booking);
  };

  cancel = async (req: Request<{ id: string }>, res: Response): Promise<void> => {
    const caller = authenticatedUser(req);
    const booking = await this.bookingService.cancel({
      userId: caller.id,
      bookingId: req.params.id,
    });
    res.status(200).json(booking);
  };

  listMine = async (req: Request, res: Response): Promise<void> => {
    const caller = authenticatedUser(req);
    const bookings = await this.bookingService.listMine(caller.id);
    res.status(200).json(bookings);
  };
}
