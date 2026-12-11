import express, { type Express } from 'express';
import { errorHandler } from './shared/middleware/error-handler';
import { notFoundHandler } from './shared/middleware/not-found';

// Builds the app without listening, so tests can drive it in memory and server.ts owns the port.
export function createApp(): Express {
  const app = express();

  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use(notFoundHandler);
  // Last, so it catches errors from every route and middleware above.
  app.use(errorHandler);

  return app;
}
