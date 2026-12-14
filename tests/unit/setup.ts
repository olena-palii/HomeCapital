import fs from 'node:fs';
import { afterEach, inject, vi } from 'vitest';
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

/** The bytes of the migrated database of `global-setup.ts`, read when the first test of a file needs them. */
let migrated: Buffer | undefined;

/**
 * Every unit test gets a copy of one migrated database from `memoryDb`, as running the migrations takes most of the
 * time of a test.
 *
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

    /** The two queries of `compare`, prepared once: SQLite takes far longer to compile them than to run them. */
    private queries?: Record<'stored' | 'worked', { all: () => unknown[] }>;

    private compare(): void {
      const { $client } = this.checked;
      let stored: string;
      try {
        this.queries ??= {
          stored: $client.prepare(`select ${STORED} from proposal_options ${ORDER}`),
          worked: $client.prepare(`select ${WORKED} from counting_candidates ${ORDER}`),
        };
        stored = JSON.stringify(this.queries.stored.all());
      } catch (err) {
        // A database a test closed has nothing to compare.
        if (err instanceof TypeError && err.message.includes('database connection is not open')) return;
        throw err;
      }
      const worked = JSON.stringify(this.queries.worked.all());
      if (stored !== worked)
        throw new Error(`The stored options differ from the views.\nStored: ${stored}\nWorked out: ${worked}`);
    }

    override changing<T>(work: () => T): T {
      const out = super.changing(work);
      if (this.depth === 0) this.compare();
      return out;
    }
  }
  const memoryDb = () => actual.openDb((migrated ??= fs.readFileSync(inject('migratedDb'))));
  return { ...actual, memoryDb, ProposalOptions: CheckedOptions };
});
