import fs from 'node:fs';
import { afterEach, inject, vi } from 'vitest';
import type { DrizzleDB } from '@db';

const STORED_OPTION_COLUMNS = `candidate_id as id, transaction_id, rule_id, with_rule_id, position, key, action, "table", kind, label, level, target_id, target_debt_id, priority, options`;
const VIEW_OPTION_COLUMNS = STORED_OPTION_COLUMNS.replace('candidate_id as id', 'id');
const OPTION_ORDER = `order by transaction_id, id, key, position`;

const STORED_RECORD_TOTALS = `select transaction_id, records, "table", record_id, round(linked, 6) as linked from transaction_record_totals order by transaction_id`;
const RECORD_TOTALS_OF_VIEW = `select transaction_id, count(*) as records, min("table") as "table", min(record_id) as record_id, round(sum(adds), 6) as linked from transaction_records group by transaction_id order by transaction_id`;

const optionChecksOfTestDatabases: (() => void)[] = [];

afterEach(() => {
  const all = optionChecksOfTestDatabases.splice(0);
  for (const check of all) check();
});

let migratedDbBytes: Buffer | undefined;

vi.mock('@db', async (original) => {
  const actual = await original<typeof import('@db')>();
  class CheckedOptions extends actual.ProposalOptions {
    constructor(private readonly checked: DrizzleDB) {
      super(checked);
      optionChecksOfTestDatabases.push(() => this.compare());
    }

    private statementsPreparedOnce?: Record<
      'stored' | 'worked' | 'totalsStored' | 'totalsWorked',
      { all: () => unknown[] }
    >;

    private compare(): void {
      const { $client } = this.checked;
      let stored: string;
      try {
        this.statementsPreparedOnce ??= {
          stored: $client.prepare(`select ${STORED_OPTION_COLUMNS} from proposal_options ${OPTION_ORDER}`),
          worked: $client.prepare(`select ${VIEW_OPTION_COLUMNS} from counting_candidates ${OPTION_ORDER}`),
          totalsStored: $client.prepare(STORED_RECORD_TOTALS),
          totalsWorked: $client.prepare(RECORD_TOTALS_OF_VIEW),
        };
        stored = JSON.stringify(this.statementsPreparedOnce.stored.all());
      } catch (err) {
        const closedByTheTest = err instanceof TypeError && err.message.includes('database connection is not open');
        if (closedByTheTest) return;
        throw err;
      }
      const totals = JSON.stringify(this.statementsPreparedOnce.totalsStored.all());
      const totalsWorked = JSON.stringify(this.statementsPreparedOnce.totalsWorked.all());
      if (totals !== totalsWorked)
        throw new Error(
          `The stored totals of records differ from the view.\nStored: ${totals}\nWorked out: ${totalsWorked}`,
        );
      const worked = JSON.stringify(this.statementsPreparedOnce.worked.all());
      if (stored !== worked)
        throw new Error(`The stored options differ from the views.\nStored: ${stored}\nWorked out: ${worked}`);
    }

    override changing<T>(work: () => T): T {
      const out = super.changing(work);
      if (this.depth === 0) this.compare();
      return out;
    }
  }
  const memoryDb = () => actual.openDb((migratedDbBytes ??= fs.readFileSync(inject('migratedDb'))));
  return { ...actual, memoryDb, ProposalOptions: CheckedOptions };
});
