import type { Result } from './errors';

/**
 * Runs work as one database transaction: every write of the work is kept, or none when it throws. Work run inside
 * another transaction becomes part of it. Built once per database in `createServices`.
 */
export type Transact = <T>(work: () => T) => T;

/** Carries a failed result out of a transaction, so the transaction undoes the writes made before the failure. */
class Rollback extends Error {
  constructor(readonly result: Result<never>) {
    super('rollback');
  }
}

/**
 * Runs work that writes through several services as one transaction, undoing every write when it fails.
 * @param transact - the database's transaction runner.
 * @param work - the writes; returns a failed result to undo them.
 * @returns the work's result.
 */
export function inTransaction<T>(transact: Transact, work: () => Result<T>): Result<T> {
  try {
    return transact(() => {
      const result = work();
      if (!result.ok) throw new Rollback(result);
      return result;
    });
  } catch (err) {
    if (err instanceof Rollback) return err.result;
    throw err;
  }
}
