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
  router.post('/', requireAdmin, controller.create);
  router.put('/:id', requireAdmin, controller.update);
  return router;
}
