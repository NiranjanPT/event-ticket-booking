import express, { type Express } from 'express';

// Builds the app without listening, so tests can drive it in memory and server.ts owns the port.
export function createApp(): Express {
  const app = express();

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  return app;
}
