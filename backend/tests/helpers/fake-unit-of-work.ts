import type { Transaction, UnitOfWork } from '../../src/shared/unit-of-work';

// Stands in for a real transaction handle; tests check it reached every write.
export const FAKE_TX = { fake: 'transaction' } as unknown as Transaction;

// Runs the work once, handing it FAKE_TX. Commit and rollback are the Mongo adapter's job,
// covered by the integration tests.
export class FakeUnitOfWork implements UnitOfWork {
  runs = 0;

  async run<T>(work: (tx: Transaction) => Promise<T>): Promise<T> {
    this.runs += 1;
    return work(FAKE_TX);
  }
}
