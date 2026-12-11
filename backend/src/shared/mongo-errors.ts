import { mongo } from 'mongoose';

const DUPLICATE_KEY_ERROR_CODE = 11000;

// MongoDB reports a unique-index violation with this code; repositories turn it into a ConflictError.
export function isDuplicateKeyError(error: unknown): boolean {
  return error instanceof mongo.MongoServerError && error.code === DUPLICATE_KEY_ERROR_CODE;
}
