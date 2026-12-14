import type { DrizzleDB } from '@db';
import { builtInSetup, unwrap } from '../proposals/helpers';
import type { FileRow } from '../proposals/helpers';
import { NOW } from '../balances/helpers';

export { unwrap };

const addSeconds = (at: Date, seconds: number) => new Date(at.getTime() + seconds * 1000);

/**
 * The services of `builtInSetup` with what the tests of approvals share: `spend` imports money out of Black, `ruleFor`
 * stores a Sure rule of one description, `approve` approves the one match of a transaction, `batch` approves a
 * selection, `status` and `records` read a transaction by its description,
 * and `clock` is the clock of the services.
 * @param db - the database of the services; a new one in memory when not given.
 */
export function approvalsSetup(db?: DrizzleDB) {
  const clock = {
    at: NOW,
    now: () => clock.at,
    add: (seconds: number) => void (clock.at = addSeconds(clock.at, seconds)),
  };
  const base = builtInSetup(db, clock.now);
  const { services, mono, file, tx, groceries } = base;
  /** Imports rows of Black, `-10 EUR` on 2026-03-03 by default, named by their descriptions. */
  const spend = (...rows: (string | FileRow)[]) =>
    file(
      mono,
      rows.map((row) => ({ original_amount: -10, ...(typeof row === 'string' ? { bank_description: row } : row) })),
    );
  /** A Sure rule of the transactions whose description has this text: by default Expense of Groceries. */
  const ruleFor = (text: string, values: Record<string, unknown> = {}) =>
    unwrap(
      services.rules.create({
        name: `Rule ${text}`,
        conditions: [{ field: 'description', operator: 'contains', values: [text] }],
        results: [{ action: 'create', table: 'expenses', category_id: groceries.id }],
        level: 'sure',
        ...values,
      }),
    );
  const approve = (description: string) => unwrap(services.proposals.approve(tx(description)));
  const batch = (...descriptions: string[]) => unwrap(services.proposals.batchApprove(descriptions.map(tx)));
  const undo = (descriptions: string[], options?: { changed?: boolean }) =>
    unwrap(services.approvals.undo(descriptions.map(tx), options));
  const status = (description: string) => services.transactions.list({ id: [tx(description)] }).items[0].status;
  const records = (description: string) => unwrap(services.transactionLinks.records(tx(description))).records;
  return { ...base, clock, spend, ruleFor, approve, batch, undo, status, records };
}

export type ApprovalsSetup = ReturnType<typeof approvalsSetup>;

/** Makes a record of a table of what is left of a transaction, as New record does. */
export function byHand(
  { services, tx }: ApprovalsSetup,
  description: string,
  table: Parameters<ApprovalsSetup['services']['transactionLinks']['create']>[1],
  values: Record<string, unknown> = {},
) {
  const defaults = unwrap(services.transactionLinks.defaults(tx(description), table));
  return unwrap(services.transactionLinks.create(tx(description), table, { ...defaults, ...values }));
}

/** `-500 EUR Out` of Black on 3 Mar, and `+500 EUR In` of Card of Privat on 4 Mar. */
export function transferOf(setup: ApprovalsSetup) {
  setup.file(setup.mono, [{ bank_description: 'Out', original_amount: -500 }]);
  setup.file(setup.privat, [
    { bank_description: 'In', original_amount: 500, date: '2026-03-04', account_number: '11112222' },
  ]);
}

/** A purchase `-45 EUR SILPO` on 2 Mar and its refund `+45 EUR SILPO back` on 10 Mar, with a Sure rule of the purchase. */
export function refundOf(setup: ApprovalsSetup) {
  setup.spend(
    { bank_description: 'SILPO', original_amount: -45, date: '2026-03-02' },
    { bank_description: 'SILPO back', original_amount: 45, date: '2026-03-10' },
  );
  unwrap(
    setup.services.rules.create({
      name: 'Shops',
      conditions: [{ field: 'description', operator: 'is', values: ['SILPO'] }],
      results: [{ action: 'create', table: 'expenses', category_id: setup.groceries.id }],
      level: 'sure',
    }),
  );
}

/** `+1000 USD Income` of Trading on 8 Mar with a Sure rule, its commission `-2 Fee`, and its tax `-1.50 Tax`. */
export function incomeOf(setup: ApprovalsSetup) {
  const usd = { original_currency: 'USD', date: '2026-03-08', account_number: '33334444' };
  setup.file(setup.xtb, [
    { ...usd, bank_description: 'Income', original_amount: 1000, bank_commission_amount: 2, bank_asset: 'AAPL' },
    { ...usd, bank_description: 'Fee', original_amount: -2 },
    { ...usd, bank_description: 'Tax', original_amount: -1.5, bank_asset: 'AAPL' },
  ]);
  setup.ruleFor('Income', {
    results: [{ action: 'create', table: 'incomes', income_category_id: setup.salary.id }],
  });
}
