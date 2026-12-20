import { linksSetup, unwrap } from '../transaction-links/helpers';
import { addAccount, addBank, newBalanceServices } from '../balances/helpers';
import { ruleOf } from '../rules/helpers';
import type { RuleValues } from '../rules/helpers';
import { CASH_INSTITUTION_ID } from '@services/institutions';
import type { DrizzleDB } from '@db';

export { unwrap };

export function proposalsSetup() {
  const base = linksSetup();
  const { services, food, tx } = base;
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
  const proposalOf = (description: string) => unwrap(services.proposals.of(tx(description)));
  return { ...base, addRule, proposalOf };
}

export type FileRow = Record<string, string | number>;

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
  const everyColumnByItsKey = [{}];
  const file = (
    institution: { id: number },
    rows: FileRow[],
    columnsOverKeysOfEachStep: Record<string, string>[] = everyColumnByItsKey,
  ) => {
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
        columnsOverKeysOfEachStep.map((own, index) => ({
          name: `Step ${index + 1}`,
          rows: data,
          columns: { ...columns, ...own },
        })),
        { institution_id: institution.id, file_name: 'statement.csv' },
      ),
    );
  };
  const tx = (description: string) => {
    const found = services.transactions.list({ size: 1000 }).items.find((t) => t.bank_description === description);
    if (!found) throw new Error(`No transaction ${description}`);
    return found.id;
  };
  const proposalOf = (description: string) => unwrap(services.proposals.of(tx(description)));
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

export function builtInOf({ services }: BuiltInSetup, kind: string) {
  const rule = services.rules.list({ kind: ['builtin'] }).items.find((each) => each.kind === kind);
  if (!rule) throw new Error(`No built-in rule ${kind}`);
  return rule;
}

export function sideOf({ services }: BuiltInSetup, id: number) {
  const defaults = unwrap(services.transactionLinks.defaults(id, 'transfers'));
  unwrap(services.transactionLinks.create(id, 'transfers', { ...defaults, type: 'transfer' }));
}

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

export type RowSide = { note: string; amount: number; account: { id: number } } & Record<string, unknown>;

export function importRows(
  services: BuiltInSetup['services'],
  institution: { id: number },
  transactionsOfEachRowByStep: RowSide[][],
): ReturnType<BuiltInSetup['file']> {
  const rows = transactionsOfEachRowByStep;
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
