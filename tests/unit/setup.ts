import { sql } from 'drizzle-orm';
import { afterEach, vi } from 'vitest';
import type { DrizzleDB } from '@db';

/** The columns of an option, in the table and in the view. */
const STORED = `candidate_id as id, transaction_id, rule_id, with_rule_id, position, key, action, "table", kind, label, level, target_id, priority, options`;
const WORKED = STORED.replace('candidate_id as id', 'id');
const ORDER = `order by transaction_id, id, key, position`;

/** The checks of the stored options of the databases a test made. */
const checks: (() => void)[] = [];

afterEach(() => {
  const all = checks.splice(0);
  for (const check of all) check();
});

/**
 * Every unit test checks the stored options: at the end of every write that keeps them, and at the end of the
 * test, the table is compared with the view `counting_candidates`, and a difference fails the test that made it.
 */
vi.mock('@db', async (original) => {
  const actual = await original<typeof import('@db')>();
  class CheckedOptions extends actual.ProposalOptions {
    constructor(private readonly checked: DrizzleDB) {
      super(checked);
      checks.push(() => this.compare());
    }

    private compare(): void {
      let stored: string;
      try {
        stored = JSON.stringify(this.checked.all(sql.raw(`select ${STORED} from proposal_options ${ORDER}`)));
      } catch (err) {
        // A database a test closed has nothing to compare.
        if (err instanceof TypeError && err.message.includes('database connection is not open')) return;
        throw err;
      }
      const worked = JSON.stringify(this.checked.all(sql.raw(`select ${WORKED} from counting_candidates ${ORDER}`)));
      if (stored !== worked)
        throw new Error(`The stored options differ from the views.\nStored: ${stored}\nWorked out: ${worked}`);
    }

    override changing<T>(work: () => T): T {
      const out = super.changing(work);
      if (this.depth === 0) this.compare();
      return out;
    }
  }
  return { ...actual, ProposalOptions: CheckedOptions };
});
