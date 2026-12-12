import { type RequestHandler, Router } from 'express';
import { requireAdmin } from '../auth/auth.middleware';
import type { EventController } from './event.controller';

export function createEventRouter(
  controller: EventController,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  // Every events endpoint needs a signed-in caller (SPEC A-1), so the check sits on the router.
  router.use(authenticate);
  router.get('/', controller.list);
  // Before any /:id route, so 'search' is never read as an event id (SPEC section 3).
  router.get('/search', controller.search);
  router.post('/', requireAdmin, controller.create);
  router.put('/:id', requireAdmin, controller.update);
  router.delete('/:id', requireAdmin, controller.delete);
  router.post('/:id/add-seats', requireAdmin, controller.addSeats);
  return router;
}
