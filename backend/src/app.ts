import express, { type Express } from 'express';
import { notFoundHandler } from './shared/middleware/not-found';

// Builds the app without listening, so tests can drive it in memory and server.ts owns the port.
export function createApp(): Express {
  const app = express();

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use(notFoundHandler);

  return app;
}
