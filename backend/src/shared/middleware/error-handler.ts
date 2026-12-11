import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors';

// Express treats a middleware as an error handler only when it declares all four parameters.
export function errorHandler(err: unknown, _req: Request, res: Response, next: NextFunction): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: { code: err.code, message: err.message, details: err.details },
    });
    return;
  }

  next(err);
}
