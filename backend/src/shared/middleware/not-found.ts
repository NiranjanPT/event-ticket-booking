import type { NextFunction, Request, Response } from 'express';
import { NotFoundError } from '../errors';

// Mounted after every route, so it only runs when nothing matched the method and path.
export function notFoundHandler(_req: Request, _res: Response, next: NextFunction): void {
  next(new NotFoundError('NOT_FOUND', 'Route not found'));
}
