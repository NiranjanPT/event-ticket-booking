import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { buildContainer } from './container';
import { createAuthRouter } from './modules/auth/auth.routes';
import { errorHandler } from './shared/middleware/error-handler';
import { notFoundHandler } from './shared/middleware/not-found';

export interface AppOptions {
  corsOrigin: string;
  jwtSecret: string;
  jwtExpiresIn: string;
  // Lowered in tests to keep hashing fast; production leaves it unset and gets the default.
  bcryptCost?: number;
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

  const { authController } = buildContainer(options);
  app.use('/api/auth', createAuthRouter(authController));

  app.use(notFoundHandler);
  // Last, so it catches errors from every route and middleware above.
  app.use(errorHandler);

  return app;
}
