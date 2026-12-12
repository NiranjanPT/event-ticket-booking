import { ConflictError, NotFoundError } from '../../shared/errors';

// Errors several endpoints answer with, so their code and message stay identical everywhere.

// Unknown or malformed event id (A-22).
export function eventNotFound(): NotFoundError {
  return new NotFoundError('EVENT_NOT_FOUND', 'Event not found');
}

// Book, cancel or add-seats once startsAt <= now (A-9).
export function eventAlreadyStarted(): ConflictError {
  return new ConflictError('EVENT_ALREADY_STARTED', 'Event has already started');
}
