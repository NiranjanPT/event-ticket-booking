import type { z } from 'zod';
import { type ErrorDetails, ValidationError } from './errors';

// One message per field (the first), keyed by its dot path. An issue with no path concerns the
// whole body, for example when no JSON body was sent at all.
function toDetails(issues: z.ZodError['issues']): ErrorDetails {
  const details: ErrorDetails = {};
  for (const issue of issues) {
    const field = issue.path.map(String).join('.') || 'body';
    details[field] ??= issue.message;
  }
  return details;
}

// The code and message a failed parse answers with. Most bodies use the generic pair; an endpoint
// with its own error code in the SPEC (INVALID_TICKET_COUNT) passes that instead.
export interface ParseFailure {
  code: string;
  message: string;
}

export const REQUEST_VALIDATION_FAILED: ParseFailure = {
  code: 'VALIDATION_ERROR',
  message: 'Request validation failed',
};

export function parseOrThrow<Schema extends z.ZodType>(
  schema: Schema,
  input: unknown,
  failure: ParseFailure = REQUEST_VALIDATION_FAILED,
): z.output<Schema> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ValidationError(failure.code, failure.message, toDetails(result.error.issues));
  }
  return result.data;
}
