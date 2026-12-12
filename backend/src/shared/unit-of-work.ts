declare const transactionBrand: unique symbol;

// An opaque handle on a running transaction. Services pass it from the unit of work to the
// repositories without looking inside, so they never import mongoose (D5). The brand stops any
// other object from being passed where a transaction is expected.
export interface Transaction {
  readonly [transactionBrand]: true;
}

export interface UnitOfWork {
  // Runs work in one transaction: every write made with tx commits together, or none does.
  // work may run more than once (transient errors such as write conflicts are retried), so it
  // must have no effects outside the transaction, and "now" is read before it, not inside.
  run<T>(work: (tx: Transaction) => Promise<T>): Promise<T>;
}
