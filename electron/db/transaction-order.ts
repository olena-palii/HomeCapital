import { sql } from 'drizzle-orm';
import type { DrizzleDB } from './connection';

/** Every transaction with its place among all of them: the only place the order is worked out. */
const ORDER = sql`insert into transaction_order (transaction_id, sequence) select t.id, row_number() over (order by t.date, t.utc_datetime, s.period_from, s.id, t.statement_position, t.id) from transactions t left join statement_transactions st on st.transaction_id = t.id and st.operation = 'created' left join statements s on s.id = st.statement_id`;

/**
 * Keeps the table `transaction_order` up to date: the only writer of it. A write that can move a transaction (add,
 * delete, or change one, or change the statement that created one) runs in `moving`, which works the whole order out
 * again at its end, in the same database transaction; a `moving` inside another one leaves it to the outermost.
 */
export class TransactionOrder {
  /** How many `moving` calls are running, one inside another. */
  private depth = 0;

  /**
   * @param db - the database.
   * @param transaction - runs work as one database transaction, or as part of the one that runs.
   */
  constructor(
    private readonly db: DrizzleDB,
    private readonly transaction: <T>(work: () => T) => T = (work) => db.transaction(() => work()),
  ) {}

  /**
   * Runs a write that can move transactions as one database transaction, or as part of the one that runs, and then
   * works the order out again, once for the outermost call. Nothing is worked out when the write throws.
   * @param work - the write.
   * @returns what `work` returns.
   */
  moving<T>(work: () => T): T {
    return this.transaction(() => {
      this.depth += 1;
      try {
        const result = work();
        if (this.depth === 1) this.refresh();
        return result;
      } finally {
        this.depth -= 1;
      }
    });
  }

  /** Works out the place of every transaction again. */
  private refresh(): void {
    this.db.run(sql`delete from transaction_order`);
    this.db.run(ORDER);
  }
}
