import { linksSetup, unwrap } from '../transaction-links/helpers';
import { addAccount, addBank, newBalanceServices } from '../balances/helpers';
import { ruleOf } from '../rules/helpers';
import type { RuleValues } from '../rules/helpers';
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
 */
export function builtInSetup(db?: DrizzleDB) {
  const services = newBalanceServices(db);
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
