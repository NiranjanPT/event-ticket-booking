import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors';

// express.json() reports an unparsable body as a SyntaxError tagged with this type.
function isMalformedJsonError(err: unknown): boolean {
  return err instanceof SyntaxError && 'type' in err && err.type === 'entity.parse.failed';
}

// express.json() reports the other bodies it can't read as client errors marked safe to expose:
// too large (413), an unsupported charset or encoding (415), an aborted upload (400) (A-24).
function bodyReadStatus(err: unknown): number | undefined {
  if (!(err instanceof Error) || !('type' in err) || typeof err.type !== 'string') return undefined;
  if (!('expose' in err) || err.expose !== true) return undefined;
  if (!('status' in err) || typeof err.status !== 'number') return undefined;
  return err.status >= 400 && err.status < 500 ? err.status : undefined;
}

const PAYLOAD_TOO_LARGE_STATUS = 413;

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
  const bodyStatus = bodyReadStatus(err);
  if (bodyStatus === PAYLOAD_TOO_LARGE_STATUS) {
    res.status(413).json({
      error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large' },
    });
    return;
  }
  if (bodyStatus !== undefined) {
    res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'Request body could not be read' },
    });
    return;
  }

  // Anything else is a bug: log it for the host's logs, but never send its message or stack to the client.
  console.error(err);
  res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' },
  });
}
