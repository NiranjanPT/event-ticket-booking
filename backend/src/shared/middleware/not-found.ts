import type { Request, Response } from 'express';

// Mounted after every route, so it only runs when nothing matched the method and path.
export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
}
