import type { Result } from './errors';

export type Transact = <T>(work: () => T) => T;

class RollbackCarryingFailedResult extends Error {
  constructor(readonly result: Result<never>) {
    super('rollback');
  }
}

export function inTransaction<T>(transact: Transact, writesUndoneOnFailedResult: () => Result<T>): Result<T> {
  try {
    return transact(() => {
      const result = writesUndoneOnFailedResult();
      if (!result.ok) throw new RollbackCarryingFailedResult(result);
      return result;
    });
  } catch (err) {
    if (err instanceof RollbackCarryingFailedResult) return err.result;
    throw err;
  }
}
