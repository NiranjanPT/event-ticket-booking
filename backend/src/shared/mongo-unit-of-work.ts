import mongoose, { type ClientSession } from 'mongoose';
import type { Transaction, UnitOfWork } from './unit-of-work';

// The only place that converts between the opaque Transaction and a MongoDB session.
function asTransaction(session: ClientSession): Transaction {
  return session as unknown as Transaction;
}

// Repositories pass the result as { session }; undefined means "not in a transaction".
export function sessionOf(tx?: Transaction): ClientSession | undefined {
  return tx as unknown as ClientSession | undefined;
}

export class MongoUnitOfWork implements UnitOfWork {
  run<T>(work: (tx: Transaction) => Promise<T>): Promise<T> {
    // Mongoose's transaction() wraps the driver's withTransaction: it commits when work resolves,
    // aborts when it throws, retries the whole of work on transient errors, and resolves to
    // work's result.
    return mongoose.connection.transaction((session) => work(asTransaction(session)));
  }
}
