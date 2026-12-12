import { type RequestHandler, Router } from 'express';
import type { BookingController } from './booking.controller';

// Every booking endpoint lives here, whatever its path prefix. The router is mounted at /api, so
// each route names its full path and carries its own authenticate: a router-level authenticate
// would answer 401 for every unknown /api path.
export function createBookingRouter(
  controller: BookingController,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  router.post('/events/:id/book', authenticate, controller.book);
  router.get('/bookings/me', authenticate, controller.listMine);
  router.post('/bookings/:id/cancel', authenticate, controller.cancel);
  return router;
}
