import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { buildContainer } from './container';
import { createAuthRouter } from './modules/auth/auth.routes';
import { createBookingRouter } from './modules/bookings/booking.routes';
import { createEventRouter } from './modules/events/event.routes';
import { type Clock, systemClock } from './shared/clock';
import { errorHandler } from './shared/middleware/error-handler';
import { notFoundHandler } from './shared/middleware/not-found';

export interface AppOptions {
  corsOrigin: string;
  jwtSecret: string;
  jwtExpiresIn: string;
  // Lowered in tests to keep hashing fast; production leaves it unset and gets the default.
  bcryptCost?: number;
  // Tests pass a FakeClock to pin "now"; production leaves it unset and gets real time (D5).
  clock?: Clock;
}

// Builds the app without listening, so tests can drive it in memory and server.ts owns the port.
export function createApp(options: AppOptions): Express {
  const app = express();

  app.use(helmet());
  // A list, not a plain string: cors then answers only a matching Origin instead of echoing the
  // configured origin to every caller.
  app.use(cors({ origin: [options.corsOrigin] }));
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  const { authController, eventController, bookingController, authenticate } = buildContainer({
    ...options,
    clock: options.clock ?? systemClock,
  });
  app.use('/api/auth', createAuthRouter(authController));
  // Before the events router, whose router-level authenticate would otherwise check
  // /api/events/:id/book a second time.
  app.use('/api', createBookingRouter(bookingController, authenticate));
  app.use('/api/events', createEventRouter(eventController, authenticate));

  app.use(notFoundHandler);
  // Last, so it catches errors from every route and middleware above.
  app.use(errorHandler);

  return app;
}
