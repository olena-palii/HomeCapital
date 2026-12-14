import { linksSetup, unwrap } from '../transaction-links/helpers';
import { addAccount, addBank, newBalanceServices } from '../balances/helpers';
import { ruleOf } from '../rules/helpers';
import type { RuleValues } from '../rules/helpers';
import { CASH_INSTITUTION_ID } from '@services/institutions';
import type { DrizzleDB } from '@db';

export { unwrap };

/**
 * The services of `linksSetup`: Monobank with Black and its statement (`-45 Groceries`, `+800 Salary`, `+12 Money
 * back`, `-105 Purchase`, `-300 To savings`, `0 Card check`), IBKR with Gold and `+30 Dividend` in USD, the category
 * Food, and the income category Salary; with `addRule` to store a rule and `proposalOf` to read the proposal of a
 * transaction by its description.
 */
export function proposalsSetup() {
  const base = linksSetup();
  const { services, food, tx } = base;
  /** Stores a rule: by default `Groceries`, description contains `groceries`, Expense of Food, Suggestion. */
  const addRule = (values: RuleValues = {}) =>
    unwrap(
      services.rules.create(
        ruleOf(
          {
            name: 'Groceries',
            conditions: [{ field: 'description', operator: 'contains', values: ['groceries'] }],
            results: [{ action: 'create', table: 'expenses', category_id: food.id }],
          },
          values,
        ),
      ),
    );
  /** The proposal of the transaction of this description. */
  const proposalOf = (description: string) => unwrap(services.proposals.of(tx(description)));
  return { ...base, addRule, proposalOf };
}

/** A row of a statement file by its field keys: `date`, `original_amount`, `account_number`, any bank value. */
export type FileRow = Record<string, string | number>;

/**
 * Services with Monobank and its EUR account Black 26201234 and multi-currency account Main 26205678, Privat and its
 * multi-currency account Card 11112222, the broker XTB and its USD account Trading 33334444, the categories Groceries
 * and Subscriptions, and the income category Salary. `file` imports the rows of one institution as one file, each row
 * on the account its `account_number` names; `tx` finds a transaction by its description.
 * @param db - the database of the services; a new one in memory when not given.
 * @param now - the clock of the services; a fixed time when not given.
 */
export function builtInSetup(db?: DrizzleDB, now?: () => Date) {
  const services = newBalanceServices(db, now);
  const mono = addBank(services, 'Monobank');
  const black = addAccount(services, {
    institution_id: mono.id,
    name: 'Black',
    currency: 'EUR',
    account_number: '26201234',
  });
  const main = addAccount(services, { institution_id: mono.id, name: 'Main', account_number: '26205678' });
  const privat = addBank(services, 'Privat');
  const card = addAccount(services, { institution_id: privat.id, name: 'Card', account_number: '11112222' });
  const xtb = unwrap(services.institutions.create({ name: 'XTB', kind: 'broker', code: 'XTB' }));
  const trading = addAccount(services, {
    institution_id: xtb.id,
    name: 'Trading',
    currency: 'USD',
    account_number: '33334444',
  });
  const groceries = unwrap(services.categories.create({ name: 'Groceries' }));
  const subscriptions = unwrap(services.categories.create({ name: 'Subscriptions' }));
  const salary = unwrap(services.incomeCategories.create({ name: 'Salary' }));
  /**
   * Imports rows of one institution as one file: a row is `-100 EUR` on 2026-03-03 of Black by default.
   * @param institution - the institution of the file.
   * @param rows - the rows, each by its field keys.
   * @param steps - the steps of the file, each reading the same rows with these columns over the field keys; one
   * step that reads every column by its key when not given.
   */
  const file = (institution: { id: number }, rows: FileRow[], steps: Record<string, string>[] = [{}]) => {
    const filled = rows.map((row): FileRow => ({
      date: '2026-03-03',
      original_amount: -100,
      original_currency: 'EUR',
      account_number: '26201234',
      ...row,
    }));
    const header = [...new Set(filled.flatMap((row) => Object.keys(row)))];
    const data = [header, ...filled.map((row) => header.map((key) => String(row[key] ?? '')))];
    const columns = Object.fromEntries(header.map((key) => [key, key]));
    return unwrap(
      services.transactions.importStatement(
        steps.map((own, index) => ({ name: `Step ${index + 1}`, rows: data, columns: { ...columns, ...own } })),
        { institution_id: institution.id, file_name: 'statement.csv' },
      ),
    );
  };
  /** The id of the transaction of this bank description. */
  const tx = (description: string) => {
    const found = services.transactions.list({ size: 1000 }).items.find((t) => t.bank_description === description);
    if (!found) throw new Error(`No transaction ${description}`);
    return found.id;
  };
  /** The proposal of the transaction of this description. */
  const proposalOf = (description: string) => unwrap(services.proposals.of(tx(description)));
  /** The label and the level of the proposal of the transaction of this description. */
  const shown = (description: string) => {
    const proposal = proposalOf(description);
    return proposal ? [proposal.label, proposal.level] : null;
  };
  return {
    services,
    mono,
    black,
    main,
    privat,
    card,
    xtb,
    trading,
    groceries,
    subscriptions,
    salary,
    file,
    tx,
    proposalOf,
    shown,
  };
}

export type BuiltInSetup = ReturnType<typeof builtInSetup>;

/** The built-in rule of a kind. */
export function builtInOf({ services }: BuiltInSetup, kind: string) {
  const rule = services.rules.list({ kind: ['builtin'] }).items.find((each) => each.kind === kind);
  if (!rule) throw new Error(`No built-in rule ${kind}`);
  return rule;
}

/** Makes one side of a transfer of the whole amount of a transaction. */
export function sideOf({ services }: BuiltInSetup, id: number) {
  const defaults = unwrap(services.transactionLinks.defaults(id, 'transfers'));
  unwrap(services.transactionLinks.create(id, 'transfers', { ...defaults, type: 'transfer' }));
}

/**
 * The account Wallet of Cash, and `cash` to import rows of it as one file, `EUR` on 2026-03-03 by default, by the
 * steps given as `file` of `builtInBuiltInSetup` takes them.
 */
export function wallet(setup: BuiltInSetup) {
  const account = addAccount(setup.services, { name: 'Wallet' });
  const cash = (rows: Record<string, string | number>[], steps: Record<string, string>[] = [{}]) => {
    const filled = rows.map((row): Record<string, string | number> => ({
      date: '2026-03-03',
      original_currency: 'EUR',
      ...row,
    }));
    const header = [...new Set(filled.flatMap((row) => Object.keys(row)))];
    const data = [header, ...filled.map((row) => header.map((key) => String(row[key] ?? '')))];
    return unwrap(
      setup.services.transactions.importStatement(
        steps.map((own, index) => ({
          name: `Step ${index + 1}`,
          rows: data,
          columns: { ...Object.fromEntries(header.map((key) => [key, key])), ...own },
        })),
        { institution_id: CASH_INSTITUTION_ID, account_id: account.id, file_name: 'cash.csv' },
      ),
    );
  };
  return { account, cash };
}

/** A transaction a step of a file makes of a row: its description, its amount, its account, and any bank value. */
export type RowSide = { note: string; amount: number; account: { id: number } } & Record<string, unknown>;

/**
 * Imports one file of an institution, each row of which gives several transactions: its first one by the first step,
 * its second one by the second step, and so on. They are of 2026-03-03 in EUR by default.
 * @param services - the services.
 * @param institution - the institution of the file.
 * @param rows - the transactions of each row.
 */
export function importRows(
  services: BuiltInSetup['services'],
  institution: { id: number },
  rows: RowSide[][],
): ReturnType<BuiltInSetup['file']> {
  const steps = Array.from({ length: Math.max(...rows.map((row) => row.length)) }, (_, index) => {
    const taken = rows.flatMap((row, at) => (row[index] ? [{ side: row[index], position: at + 1 }] : []));
    const values = taken.map(({ side: { note, amount, account, ...rest } }) => ({
      date: '2026-03-03',
      original_currency: 'EUR',
      bank_description: note,
      original_amount: amount,
      account_id: account.id,
      ...(rest as FileRow),
    })) as FileRow[];
    const header = [...new Set(values.flatMap((each) => Object.keys(each)))];
    return {
      name: `Step ${index + 1}`,
      rows: [header, ...values.map((each) => header.map((key) => String(each[key] ?? '')))],
      columns: Object.fromEntries(header.map((key) => [key, key])),
      positions: taken.map(({ position }) => position),
    };
  });
  const result = unwrap(
    services.transactions.importStatement(steps, { institution_id: institution.id, file_name: 'statement.csv' }),
  );
  if (result.failed > 0) throw new Error(JSON.stringify(result.failedRows));
  return result;
}
