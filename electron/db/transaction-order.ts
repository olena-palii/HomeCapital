import { sql } from 'drizzle-orm';
import type { DrizzleDB } from './connection';

const INSERT_PLACE_OF_EVERY_TRANSACTION = sql`insert into transaction_order (transaction_id, sequence) select t.id, row_number() over (order by t.date, t.utc_datetime, s.period_from, s.id, t.statement_position, t.id) from transactions t left join statement_transactions st on st.transaction_id = t.id and st.operation = 'created' left join statements s on s.id = st.statement_id`;

export class TransactionOrder {
  private nestedMovingCalls = 0;

  constructor(
    private readonly db: DrizzleDB,
    private readonly runAsOneOrJoinRunning: <T>(work: () => T) => T = (work) => db.transaction(() => work()),
  ) {}

  moving<T>(work: () => T): T {
    return this.runAsOneOrJoinRunning(() => {
      this.nestedMovingCalls += 1;
      try {
        const result = work();
        const isOutermost = this.nestedMovingCalls === 1;
        if (isOutermost) this.workOutEveryPlaceAgain();
        return result;
      } finally {
        this.nestedMovingCalls -= 1;
      }
    });
  }

  private workOutEveryPlaceAgain(): void {
    this.db.run(sql`delete from transaction_order`);
    this.db.run(INSERT_PLACE_OF_EVERY_TRANSACTION);
  }
}
