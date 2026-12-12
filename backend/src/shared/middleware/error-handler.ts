import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors';

// express.json() reports an unparsable body as a SyntaxError tagged with this type.
function isMalformedJsonError(err: unknown): boolean {
  return err instanceof SyntaxError && 'type' in err && err.type === 'entity.parse.failed';
}

// express.json() reports the other bodies it can't read as client errors marked safe to expose:
// too large (413), an unsupported charset or encoding (415), an aborted upload (400) (A-24).
interface BodyReadError extends Error {
  type: string;
  expose: true;
  status: number;
}

function isBodyReadError(err: unknown): err is BodyReadError {
  return (
    err instanceof Error &&
    'type' in err &&
    typeof err.type === 'string' &&
    'expose' in err &&
    err.expose === true &&
    'status' in err &&
    typeof err.status === 'number' &&
    err.status >= 400 &&
    err.status < 500
  );
}

// Express treats a middleware as an error handler only when it declares all four parameters.
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: { code: err.code, message: err.message, details: err.details },
    });
    return;
  }

  if (isMalformedJsonError(err)) {
    res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'Request body is not valid JSON' },
    });
    return;
  }

  // The client's mistake, not a crash: answered without a log line.
  if (isBodyReadError(err)) {
    const tooLarge = err.status === 413;
    res.status(tooLarge ? 413 : 400).json({
      error: tooLarge
        ? { code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large' }
        : { code: 'VALIDATION_ERROR', message: 'Request body could not be read' },
    });
    return;
  }

  // Anything else is a bug: log it for the host's logs, but never send its message or stack to the client.
  console.error(err);
  res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' },
  });
}
