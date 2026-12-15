import { vi } from 'vitest';
import type { DrizzleDB } from '@db';
import type { RulePeriod } from '@db';
import { builtInOf, builtInSetup, unwrap } from '../proposals/helpers';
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
  const undo = (descriptions: string[], options?: { edited?: boolean }) =>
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

/** The vacation of the tests of reviews: 1 to 10 March 2026. */
export const MARCH: RulePeriod = { date_from: '2026-03-01', date_to: '2026-03-10' };

/**
 * The services of `approvalsSetup` with the category Vacation, the result of Vacations, which applies to Groceries and
 * has no period yet. `approved` imports money out of Black, `-10 EUR` on 2026-03-03 by default, and approves each as
 * an expense of Groceries by a rule of its own; `save` changes Vacations as its dialog does once the user confirmed it,
 * and answers how many reviews it opened;
 * `shown` gives the status, the label, and the level of a listed transaction; `options` the labels of its matches;
 * `answer` approves one of them; `expenseOf` reads its expense; `later` moves the clocks on.
 * @param db - the database of the services; a new one in memory when not given.
 */
export function reviewsSetup(db?: DrizzleDB) {
  const base = approvalsSetup(db);
  const { services, tx, groceries } = base;
  const vacation = unwrap(services.categories.create({ name: 'Vacation' }));
  const rule = builtInOf(base, 'vacation');
  const save = (patch: Record<string, unknown>) => {
    const saved = unwrap(services.proposals.saveRule(rule.id, patch, { confirmed: true }));
    return saved.saved ? saved.reviews : null;
  };
  save({ category_id: vacation.id, category_ids: [groceries.id] });
  const approved = (...rows: (string | FileRow)[]) => {
    base.spend(...rows);
    for (const row of rows) {
      const description = typeof row === 'string' ? row : String(row.bank_description);
      base.ruleFor(description);
      base.approve(description);
    }
  };
  const shown = (description: string) => {
    const [row] = services.transactions.list({ id: [tx(description)], currency: 'EUR' }).items;
    return [row.status, row.proposal?.label ?? null, row.proposal?.level ?? null];
  };
  const options = (description: string) => base.proposalOf(description)?.matches.map((match) => match.label);
  const answer = (description: string, label: string) => {
    const match = base.proposalOf(description)?.matches.find((each) => each.label === label);
    if (!match) throw new Error(`No match ${label} of ${description}`);
    return unwrap(services.proposals.approve(tx(description), match.key));
  };
  const expenseOf = (description: string) => {
    const [record] = base.records(description);
    const expense = record && services.expenses.get(record.id);
    if (!expense) throw new Error(`No expense of ${description}`);
    return expense;
  };
  /** Moves the clock of the writes, which a test fakes, and that of the services on. */
  const later = (seconds = 60) => {
    vi.setSystemTime(Date.now() + seconds * 1000);
    base.clock.add(seconds);
  };
  return { ...base, vacation, rule, save, approved, shown, options, answer, expenseOf, later };
}

export type ReviewsSetup = ReturnType<typeof reviewsSetup>;

/** A row of a statement of Black with an id of the bank: `-10 EUR` on 2026-03-03 by default. */
export type BankRow = { id: string; description: string; amount?: number } & FileRow;

/**
 * The services of `approvalsSetup` with the category Transport and two Sure rules: `Rule SILPO`, Expense of
 * Groceries, and `Rule UBER`, Expense of Transport. `bank` imports rows of Black with an id of the bank, so an import
 * of the same id again changes the transaction; `approved` imports them and approves each. The other helpers read a
 * transaction by its id of the bank: `shown` the status, the label, and the level of its row, `proposalOf` its
 * proposal, `answer` approves its match of a label, `recordsOf` reads its records, `expenseOf` its one expense; `later`
 * moves the clocks on.
 * @param db - the database of the services; a new one in memory when not given.
 */
export function bankSetup(db?: DrizzleDB) {
  const base = approvalsSetup(db);
  const { services, mono, file } = base;
  const transport = unwrap(services.categories.create({ name: 'Transport' }));
  const silpo = base.ruleFor('SILPO');
  const uber = base.ruleFor('UBER', {
    results: [{ action: 'create', table: 'expenses', category_id: transport.id }],
  });
  const bank = (...rows: BankRow[]) =>
    file(
      mono,
      rows.map(({ id, description, amount = -10, ...rest }) => ({
        bank_transaction_id: id,
        bank_description: description,
        original_amount: amount,
        ...rest,
      })),
    );
  const txOf = (id: string) => {
    const found = services.transactions.list({ size: 1000 }).items.find((t) => t.bank_transaction_id === id);
    if (!found) throw new Error(`No transaction ${id}`);
    return found.id;
  };
  const approved = (...rows: BankRow[]) => {
    bank(...rows);
    for (const { id } of rows) unwrap(services.proposals.approve(txOf(id)));
  };
  const shown = (id: string) => {
    const [row] = services.transactions.list({ id: [txOf(id)], currency: 'EUR' }).items;
    return [row.status, row.proposal?.label ?? null, row.proposal?.level ?? null];
  };
  const proposalOf = (id: string) => unwrap(services.proposals.of(txOf(id)));
  const answer = (id: string, label: string) => {
    const match = proposalOf(id)?.matches.find((each) => each.label === label);
    if (!match) throw new Error(`No match ${label} of ${id}`);
    return unwrap(services.proposals.approve(txOf(id), match.key));
  };
  const recordsOf = (id: string) => unwrap(services.transactionLinks.records(txOf(id))).records;
  const expenseOf = (id: string) => {
    const [record] = recordsOf(id);
    const expense = record && services.expenses.get(record.id);
    if (!expense) throw new Error(`No expense of ${id}`);
    return expense;
  };
  /** Moves the clock of the writes, which a test fakes, and that of the services on. */
  const later = (seconds = 60) => {
    vi.setSystemTime(Date.now() + seconds * 1000);
    base.clock.add(seconds);
  };
  return {
    ...base,
    transport,
    silpo,
    uber,
    bank,
    txOf,
    approved,
    shown,
    proposalOf,
    answer,
    recordsOf,
    expenseOf,
    later,
  };
}

export type BankSetup = ReturnType<typeof bankSetup>;
