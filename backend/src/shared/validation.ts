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

export function parseOrThrow<Schema extends z.ZodType>(
  schema: Schema,
  input: unknown,
): z.output<Schema> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ValidationError(
      'VALIDATION_ERROR',
      'Request validation failed',
      toDetails(result.error.issues),
    );
  }
  return result.data;
}
