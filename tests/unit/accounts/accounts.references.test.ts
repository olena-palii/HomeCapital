import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { oneStep } from '../transactions/helpers';
import { addAccount, addBalance, addBank, newServices } from './helpers';

const IN_USE = 'Accounts with related records cannot be deleted.';

/** Services with the Monobank account Black, which has balances in USD and EUR, and the empty account White. */
function setup() {
  const services = newServices();
  const mono = addBank(services, 'Monobank');
  const black = addAccount(services, { institution_id: mono.id, name: 'Black' });
  const white = addAccount(services, { institution_id: mono.id, name: 'White' });
  const usd = addBalance(services, { account_id: black.id, original_currency: 'USD' });
  const eur = addBalance(services, { account_id: black.id, original_currency: 'EUR' });
  return { services, black, white, usd, eur };
}

describe('AccountService with related balances', () => {
  it('an account with balances in other currencies cannot take one currency, and can take the currency of all its balances', () => {
    const { services, black, white, eur } = setup();
    const kept = {
      ok: false,
      issues: [{ field: 'currency', message: 'Account has records in other currencies' }],
    };
    expect(services.accounts.update(black.id, { currency: 'USD' })).toEqual(kept);
    expect(services.accounts.batchUpdate([white.id, black.id], { currency: 'USD' })).toEqual(kept);
    expect(services.accounts.get(white.id)?.currency).toBeNull();

    unwrap(services.balances.delete(eur.id));
    expect(unwrap(services.accounts.update(black.id, { currency: 'USD' })).currency).toBe('USD');
    expect(unwrap(services.accounts.update(white.id, { currency: 'UAH' })).currency).toBe('UAH');
  });

  it('an account with balances is kept by delete and batch delete, and the message names balances', () => {
    const { services, black, white } = setup();
    expect(services.accounts.delete(black.id)).toEqual({ ok: false, issues: [{ message: IN_USE }] });
    const res = unwrap(services.accounts.batchDelete([black.id, white.id]));
    expect(res.deleted).toBe(1);
    // A kept account comes with its institution, so the page can name it: "Monobank - Black".
    expect(res.errors.map((e) => [e.row.institution_name, e.row.name, e.message])).toEqual([
      ['Monobank', 'Black', IN_USE],
    ]);
    expect(services.accounts.get(black.id)).not.toBeNull();
  });

  it('the relations of an account are its balances of every year with their original currencies, and nothing without balances', () => {
    const { services, black, white } = setup();
    addBalance(services, { account_id: black.id, original_currency: 'EUR', date: '2024-01-05' });
    expect(services.accounts.relations(black.id)).toEqual([
      { table: 'balances', count: 3, currencies: ['EUR', 'USD'] },
    ]);
    expect(services.accounts.relations(white.id)).toEqual([]);
    expect(services.accounts.relations(9999)).toEqual([]);
  });

  it('an account with a transfer on either side is kept on delete and lists its transfers among its relations', () => {
    const services = newServices();
    const mono = addBank(services, 'Monobank');
    const [black, white, gold] = ['Black', 'White', 'Gold'].map((name) =>
      addAccount(services, { institution_id: mono.id, name }),
    );
    const sent = (id: number, values: object = {}) => ({
      ...{ from_account_id: id, sent_date: '2026-03-10', sent_amount: 10, sent_currency: 'EUR' },
      ...values,
    });
    const received = (id: number, values: object = {}) => ({
      ...{ to_account_id: id, received_date: '2026-03-10', received_amount: 10, received_currency: 'EUR' },
      ...values,
    });
    const transfer = (input: Record<string, unknown>) => unwrap(services.transfers.create(input));
    transfer({ ...sent(black.id), ...received(white.id) });
    transfer(sent(white.id, { sent_currency: 'USD', sent_date: '2024-01-05' }));
    // An account on both sides of a transfer has one transfer.
    transfer({ ...sent(white.id), ...received(white.id, { received_currency: 'CZK', received_amount: 250 }) });
    expect(services.accounts.relations(black.id)).toEqual([{ table: 'transfers', count: 1, currencies: ['EUR'] }]);
    expect(services.accounts.relations(white.id)).toEqual([
      { table: 'transfers', count: 3, currencies: ['CZK', 'EUR', 'USD'] },
    ]);
    expect(services.accounts.relations(gold.id)).toEqual([]);
    // An account keeps no single currency its transfers are not in.
    const kept = { ok: false, issues: [{ field: 'currency', message: 'Account has records in other currencies' }] };
    expect(services.accounts.update(black.id, { currency: 'USD' })).toEqual(kept);
    expect(services.accounts.batchUpdate([gold.id, white.id], { currency: 'EUR' })).toEqual(kept);
    expect(unwrap(services.accounts.update(black.id, { currency: 'EUR' })).currency).toBe('EUR');
    for (const account of [black, white])
      expect(services.accounts.delete(account.id)).toEqual({ ok: false, issues: [{ message: IN_USE }] });
    const result = unwrap(services.accounts.batchDelete([black.id, white.id, gold.id]));
    expect([result.deleted, result.failed]).toEqual([1, 2]);
  });
});

describe('AccountService with related records of the five tables', () => {
  /** An account Black of Monobank and an account Main of IBKR, and what adds a record of each of the five tables. */
  function records() {
    const services = newServices();
    const mono = addBank(services, 'Monobank');
    const ibkr = unwrap(services.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
    const black = addAccount(services, { institution_id: mono.id, name: 'Black' });
    const main = addAccount(services, { institution_id: ibkr.id, name: 'Main' });
    const food = unwrap(services.categories.create({ name: 'Food' }));
    const salary = unwrap(services.incomeCategories.create({ name: 'Salary' }));
    const base = { date: '2026-03-10', original_amount: 10, original_currency: 'EUR' };
    const add = {
      expenses: (input: object = {}) => unwrap(services.expenses.create({ ...base, category_id: food.id, ...input })),
      incomes: (input: object = {}) => unwrap(services.incomes.create({ ...base, category_id: salary.id, ...input })),
      taxes: (input: object = {}) => unwrap(services.taxes.create({ ...base, ...input })),
      commissions: (input: object = {}) => unwrap(services.commissions.create({ ...base, ...input })),
      dividends: (input: object = {}) =>
        unwrap(services.dividends.create({ ...base, broker_id: ibkr.id, stock: 'AAPL', ...input })),
    };
    return { services, mono, ibkr, black, main, add };
  }
  const TABLES = ['expenses', 'incomes', 'taxes', 'commissions', 'dividends'] as const;

  it('the relations count the records of the five tables with their currencies, after balances and transfers', () => {
    const { services, black, main, add } = records();
    addBalance(services, { account_id: black.id, original_currency: 'EUR' });
    add.commissions({ account_id: black.id });
    add.taxes({ account_id: black.id, original_currency: 'USD' });
    add.incomes({ account_id: black.id });
    add.expenses({ account_id: black.id });
    add.expenses({ account_id: black.id, original_currency: 'UAH', date: '2024-01-05' });
    add.dividends({ account_id: main.id });
    expect(services.accounts.relations(black.id)).toEqual([
      { table: 'balances', count: 1, currencies: ['EUR'] },
      { table: 'expenses', count: 2, currencies: ['EUR', 'UAH'] },
      { table: 'incomes', count: 1, currencies: ['EUR'] },
      { table: 'taxes', count: 1, currencies: ['USD'] },
      { table: 'commissions', count: 1, currencies: ['EUR'] },
    ]);
    expect(services.accounts.relations(main.id)).toEqual([{ table: 'dividends', count: 1, currencies: ['EUR'] }]);
  });

  it('an account that a record of any of the five tables points at is kept by delete and batch delete', () => {
    for (const table of TABLES) {
      const { services, black, main, add } = records();
      const account = table === 'dividends' ? main : black;
      const other = table === 'dividends' ? black : main;
      add[table]({ account_id: account.id });
      expect(services.accounts.delete(account.id), table).toEqual({ ok: false, issues: [{ message: IN_USE }] });
      const res = unwrap(services.accounts.batchDelete([account.id, other.id]));
      expect([res.deleted, res.errors.map((e) => e.message)], table).toEqual([1, [IN_USE]]);
    }
  });

  it('an account does not take a currency while a record on it is in another one, and takes the one all have', () => {
    for (const table of TABLES) {
      const { services, black, main, add } = records();
      const account = table === 'dividends' ? main : black;
      const record = add[table]({ account_id: account.id, original_currency: 'USD' });
      expect(services.accounts.update(account.id, { currency: 'EUR' }), table).toEqual({
        ok: false,
        issues: [{ field: 'currency', message: 'Account has records in other currencies' }],
      });
      expect(unwrap(services.accounts.update(account.id, { currency: 'USD' })).currency).toBe('USD');
      expect(services[table].get(record.id)).toMatchObject({ account_id: account.id });
    }
  });

  it('the institution of an account with related records is not changed; an account nothing points at moves', () => {
    const { services, mono, ibkr, black, add } = records();
    const white = addAccount(services, { institution_id: mono.id, name: 'White' });
    add.expenses({ account_id: black.id });
    const kept = {
      ok: false,
      issues: [{ field: 'institution_id', message: 'Accounts with related records cannot change the institution' }],
    };
    expect(services.accounts.update(black.id, { institution_id: ibkr.id })).toEqual(kept);
    expect(services.accounts.batchUpdate([white.id, black.id], { institution_id: ibkr.id })).toEqual(kept);
    expect(services.accounts.get(white.id)?.institution_id).toBe(mono.id);
    expect(unwrap(services.accounts.update(black.id, { institution_id: mono.id, name: 'Dark' })).name).toBe('Dark');
    expect(unwrap(services.accounts.update(white.id, { institution_id: ibkr.id })).institution_id).toBe(ibkr.id);
  });
});

describe('AccountService with related transactions', () => {
  /** Services with the account Black of Monobank, which has transactions in USD and EUR. */
  function withTransactions() {
    const services = newServices();
    const mono = addBank(services, 'Monobank');
    const privat = addBank(services, 'Privatbank');
    const black = addAccount(services, { institution_id: mono.id, name: 'Black' });
    unwrap(
      services.transactions.importStatement(
        oneStep([
          ['date', 'original_amount', 'original_currency'],
          ['2026-03-01', '-5', 'USD'],
          ['2026-03-02', '7', 'EUR'],
        ]),
        { institution_id: mono.id, account_id: black.id, file_name: 'black.csv' },
      ),
    );
    return { services, black, privat };
  }

  it('lists the transactions with their currencies among the related records', () => {
    const { services, black } = withTransactions();
    expect(services.accounts.relations(black.id)[0]).toEqual({
      table: 'transactions',
      count: 2,
      currencies: ['EUR', 'USD'],
    });
  });

  it('is not deleted, does not move to another institution, and takes no currency its transactions are not in', () => {
    const { services, black, privat } = withTransactions();
    expect(services.accounts.delete(black.id)).toEqual({ ok: false, issues: [{ message: IN_USE }] });
    expect(services.accounts.update(black.id, { institution_id: privat.id }).ok).toBe(false);
    expect(services.accounts.update(black.id, { currency: 'USD' })).toEqual({
      ok: false,
      issues: [{ field: 'currency', message: 'Account has records in other currencies' }],
    });
    expect(services.accounts.get(black.id)).toMatchObject({ currency: null, institution_id: black.institution_id });
  });
});

describe('AccountService with related statement imports', () => {
  /** Services with the accounts Black and White of Monobank, and what imports a file of rows of the given accounts. */
  function withImports() {
    const services = newServices();
    const mono = addBank(services, 'Monobank');
    const black = addAccount(services, { institution_id: mono.id, name: 'Black', account_number: '26201111' });
    const white = addAccount(services, { institution_id: mono.id, name: 'White', account_number: '26202222' });
    const importOf = (...numbers: string[]) =>
      unwrap(
        services.transactions.importStatement(
          oneStep([
            ['date', 'account_number', 'original_amount', 'original_currency'],
            ...numbers.map((n) => ['2026-03-01', n, '1', 'EUR']),
          ]),
          { institution_id: mono.id, file_name: 'statement.csv' },
        ),
      ).statement_import_id as number;
    /** Deletes the transactions of an account and then the account. */
    const deleteAccount = (accountId: number) => {
      unwrap(services.transactions.batchDelete({ account_id: [accountId] }));
      unwrap(services.accounts.delete(accountId));
    };
    return { services, black, white, importOf, deleteAccount };
  }

  it('relations of an account count the imports that have a statement of it', () => {
    const { services, black, importOf } = withImports();
    importOf('1111');
    importOf('1111', '2222');
    expect(services.accounts.relations(black.id)).toEqual([
      { table: 'transactions', count: 1, currencies: ['EUR'] },
      { table: 'statement_imports', count: 2, currencies: [] },
    ]);
  });

  it('deleting the accounts of an import deletes the import left without statements', () => {
    const { services, black, white, importOf, deleteAccount } = withImports();
    importOf('1111', '2222');
    deleteAccount(black.id);
    deleteAccount(white.id);
    expect(services.statementImports.list().total).toBe(0);
  });

  it('an import with a statement of another account stays when one of its accounts is deleted', () => {
    const { services, black, white, importOf, deleteAccount } = withImports();
    const id = importOf('1111', '2222');
    deleteAccount(black.id);
    expect(services.statementImports.list().items.map((item) => [item.id, item.accounts])).toEqual([[id, 1]]);
    expect(services.accounts.relations(white.id)).toContainEqual({
      table: 'statement_imports',
      count: 1,
      currencies: [],
    });
  });
});

describe('AccountService with cards', () => {
  it('an account with cards in other currencies does not take a currency', () => {
    const services = newServices();
    const mono = addBank(services, 'Monobank');
    const main = addAccount(services, { institution_id: mono.id, name: 'Main' });
    const kept = { ok: false, issues: [{ field: 'currency', message: 'Account has cards in other currencies' }] };
    const card = unwrap(
      services.cards.create({ account_id: main.id, name: 'Black', last_four: '0727', currency: 'UAH' }),
    );
    expect(services.accounts.update(main.id, { currency: 'EUR' })).toEqual(kept);
    expect(services.accounts.batchUpdate([main.id], { currency: 'EUR' })).toEqual(kept);
    expect(unwrap(services.accounts.update(main.id, { currency: 'UAH' })).currency).toBe('UAH');
    unwrap(services.accounts.update(main.id, { currency: '' }));
    // A multi-currency card is in other currencies than any one.
    unwrap(services.cards.update(card.id, { currency: '' }));
    expect(services.accounts.update(main.id, { currency: 'UAH' })).toEqual(kept);
  });

  it('deleting an account deletes its cards', () => {
    const services = newServices();
    const mono = addBank(services, 'Monobank');
    const main = addAccount(services, { institution_id: mono.id, name: 'Main' });
    const other = addAccount(services, { institution_id: mono.id, name: 'Other' });
    unwrap(services.cards.create({ account_id: main.id, name: 'Black', last_four: '0727' }));
    const kept = unwrap(services.cards.create({ account_id: other.id, name: 'White', last_four: '0411' }));
    expect(services.accounts.relations(main.id)).toEqual([]);
    unwrap(services.accounts.batchDelete([main.id]));
    expect(services.cards.list().items.map((card) => card.id)).toEqual([kept.id]);
  });
});
