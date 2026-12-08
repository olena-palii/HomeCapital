import { describe, it, expect } from 'vitest';
import { CASH_INSTITUTION_ID } from '@services';
import type { AccountField } from '@services';
import { unwrap } from '../helpers';
import { addAccount, addBank, newServices } from './helpers';
import type { Services } from './helpers';

const EUR = { date: '2023-06-01', amount: 1200, currency: 'EUR' };
const USD = { date: '2023-09-14', amount: 300, currency: 'USD' };

const OTHER_CURRENCIES = {
  ok: false,
  issues: [{ field: 'currency', message: 'Account has start balances in other currencies' }],
};

/** The reasons of the failed rows of an import, in file order. */
function reasons(result: { failedRows: string[][] }) {
  return result.failedRows.slice(1).map((row) => row[row.length - 1]);
}

/** The start balances of a listed account. */
function startBalancesOf(services: Services, id: number) {
  return services.accounts.list().items.find((account) => account.id === id)?.start_balances;
}

describe('AccountService start balances', () => {
  it('an account created with a start balance lists it, and one created without lists none', () => {
    const services = newServices();
    const fio = addBank(services, 'Fio');
    const main = addAccount(services, {
      institution_id: fio.id,
      name: 'Main',
      currency: 'CZK',
      start_balances: [{ date: '2024-01-01', amount: 12500, currency: 'CZK' }],
    });
    const plain = addAccount(services, { institution_id: fio.id, name: 'Plain' });
    expect(startBalancesOf(services, main.id)).toEqual([{ date: '2024-01-01', amount: 12500, currency: 'CZK' }]);
    expect(startBalancesOf(services, plain.id)).toEqual([]);
  });

  it('a multi-currency account keeps a start balance per currency, listed by currency', () => {
    const services = newServices();
    const wise = addBank(services, 'Wise');
    const main = addAccount(services, {
      institution_id: wise.id,
      name: 'Main',
      start_balances: [
        { date: '2023-09-14', amount: 300, currency: 'USD' },
        { date: '2023-06-01', amount: 1200, currency: 'EUR' },
      ],
    });
    expect(startBalancesOf(services, main.id)).toEqual([
      { date: '2023-06-01', amount: 1200, currency: 'EUR' },
      { date: '2023-09-14', amount: 300, currency: 'USD' },
    ]);
  });

  it('an update with start balances replaces them, and a currency left out loses its start balance', () => {
    const services = newServices();
    const main = addAccount(services, { start_balances: [EUR, USD] });
    unwrap(
      services.accounts.update(main.id, {
        start_balances: [
          { date: '2023-07-01', amount: 900, currency: 'EUR' },
          { date: '2024-02-01', amount: 50, currency: 'CZK' },
        ],
      }),
    );
    expect(startBalancesOf(services, main.id)).toEqual([
      { date: '2024-02-01', amount: 50, currency: 'CZK' },
      { date: '2023-07-01', amount: 900, currency: 'EUR' },
    ]);
    unwrap(services.accounts.update(main.id, { start_balances: [] }));
    expect(startBalancesOf(services, main.id)).toEqual([]);
  });

  it('an update without start balances keeps the stored ones', () => {
    const services = newServices();
    const main = addAccount(services, { start_balances: [EUR] });
    unwrap(services.accounts.update(main.id, { name: 'Renamed', status: 'closed' }));
    expect(startBalancesOf(services, main.id)).toEqual([EUR]);
  });

  it('a start balance below zero and one of zero are kept', () => {
    const services = newServices();
    const main = addAccount(services, {
      start_balances: [
        { date: '2025-03-01', amount: -4000.5, currency: 'UAH' },
        { date: '2025-03-01', amount: 0, currency: 'EUR' },
      ],
    });
    expect(startBalancesOf(services, main.id)?.map((balance) => balance.amount)).toEqual([0, -4000.5]);
  });

  it('a row without a date, an amount, or a currency fails under its own field, and nothing is written', () => {
    const services = newServices();
    expect(
      services.accounts.create({
        institution_id: CASH_INSTITUTION_ID,
        name: 'Wallet',
        start_balances: [EUR, { date: '', amount: null, currency: '' }, { date: '2024-01-01', currency: 'USD' }],
      }),
    ).toEqual({
      ok: false,
      issues: [
        { field: 'start_balances.1.date', message: 'Date is required' },
        { field: 'start_balances.1.amount', message: 'Amount is required' },
        { field: 'start_balances.1.currency', message: 'Currency is required' },
        { field: 'start_balances.2.amount', message: 'Amount is required' },
      ],
    });
    expect(services.accounts.list().items).toEqual([]);
  });

  it('a date that is not a date and a currency outside the catalog fail under their fields', () => {
    const services = newServices();
    const main = addAccount(services);
    expect(
      services.accounts.update(main.id, {
        start_balances: [{ date: '2024-02-30', amount: 'ten', currency: 'XXX' }],
      }),
    ).toEqual({
      ok: false,
      issues: [
        { field: 'start_balances.0.date', message: 'Invalid date: 2024-02-30. Expected format: YYYY-MM-DD' },
        { field: 'start_balances.0.amount', message: 'Invalid amount: ten. Expected format: number' },
        { field: 'start_balances.0.currency', message: 'Unsupported currency: XXX' },
      ],
    });
  });

  it('a second row of one currency fails with Duplicate currency', () => {
    const services = newServices();
    const main = addAccount(services);
    expect(
      services.accounts.update(main.id, { start_balances: [EUR, { date: '2024-05-05', amount: 1, currency: 'eur' }] }),
    ).toEqual({ ok: false, issues: [{ field: 'start_balances.1.currency', message: 'Duplicate currency: EUR' }] });
    expect(startBalancesOf(services, main.id)).toEqual([]);
  });

  it('a second row of one currency fails with Duplicate currency when the first row has another issue', () => {
    const services = newServices();
    const main = addAccount(services);
    expect(
      services.accounts.update(main.id, {
        start_balances: [
          { date: '', amount: 100, currency: 'EUR' },
          { date: '2024-01-01', amount: 200, currency: 'EUR' },
        ],
      }),
    ).toEqual({
      ok: false,
      issues: [
        { field: 'start_balances.0.date', message: 'Date is required' },
        { field: 'start_balances.1.currency', message: 'Duplicate currency: EUR' },
      ],
    });
  });

  it('an account with a currency refuses a start balance in another currency', () => {
    const services = newServices();
    const refused = {
      ok: false,
      issues: [
        { field: 'start_balances.0.currency', message: 'Start balance must be in CZK, the currency of its account' },
      ],
    };
    expect(
      services.accounts.create({
        institution_id: CASH_INSTITUTION_ID,
        name: 'Safe',
        currency: 'CZK',
        start_balances: [EUR],
      }),
    ).toEqual(refused);
    expect(services.accounts.list().items).toEqual([]);
    const safe = addAccount(services, { name: 'Safe', currency: 'CZK' });
    expect(services.accounts.update(safe.id, { start_balances: [EUR] })).toEqual(refused);
  });

  it('an update that gives the account a currency checks the start balances sent with it', () => {
    const services = newServices();
    const main = addAccount(services, { start_balances: [EUR, USD] });
    expect(services.accounts.update(main.id, { currency: 'USD', start_balances: [EUR] })).toEqual({
      ok: false,
      issues: [
        { field: 'start_balances.0.currency', message: 'Start balance must be in USD, the currency of its account' },
      ],
    });
    expect(services.accounts.get(main.id)?.currency).toBeNull();
    unwrap(services.accounts.update(main.id, { currency: 'USD', start_balances: [USD] }));
    expect(services.accounts.get(main.id)?.currency).toBe('USD');
    expect(startBalancesOf(services, main.id)).toEqual([USD]);
  });

  it('an update that gives the account a currency without start balances fails when a stored one is in another currency', () => {
    const services = newServices();
    const main = addAccount(services, { start_balances: [EUR] });
    expect(services.accounts.update(main.id, { currency: 'USD' })).toEqual(OTHER_CURRENCIES);
    expect(unwrap(services.accounts.update(main.id, { currency: 'EUR' })).currency).toBe('EUR');
  });

  it('a failed account write keeps the stored start balances', () => {
    const services = newServices();
    const main = addAccount(services, { start_balances: [EUR] });
    expect(services.accounts.update(main.id, { name: '', start_balances: [USD] }).ok).toBe(false);
    expect(startBalancesOf(services, main.id)).toEqual([EUR]);
  });

  it('a batch update of the currency is rejected when one of the accounts has a start balance in another currency', () => {
    const services = newServices();
    const wallet = addAccount(services, { start_balances: [EUR] });
    const safe = addAccount(services, { name: 'Safe' });
    expect(services.accounts.batchUpdate([wallet.id, safe.id], { currency: 'USD' })).toEqual(OTHER_CURRENCIES);
    expect(services.accounts.get(safe.id)?.currency).toBeNull();
    expect(unwrap(services.accounts.batchUpdate([wallet.id, safe.id], { currency: 'EUR' }))).toEqual({ updated: 2 });
    expect(services.accounts.batchUpdate([wallet.id], { start_balances: [] } as never)).toEqual({
      ok: false,
      issues: [{ field: 'start_balances', message: 'Batch update is not supported for start_balances field' }],
    });
  });

  it('deleting an account deletes its start balances, and they do not keep it from being deleted', () => {
    const services = newServices();
    const main = addAccount(services, { start_balances: [EUR] });
    expect(services.accounts.relations(main.id)).toEqual([]);
    expect(unwrap(services.accounts.batchDelete([main.id]))).toMatchObject({ deleted: 1, failed: 0 });
    // An account of the same id would list the rows left behind.
    const again = addAccount(services);
    expect(startBalancesOf(services, again.id)).toEqual([]);
  });

  it('an account with start balances and no related records moves to another institution', () => {
    const services = newServices();
    const fio = addBank(services, 'Fio');
    const north = addBank(services, 'Northbank');
    const main = addAccount(services, { institution_id: fio.id, name: 'Main', start_balances: [EUR] });
    expect(unwrap(services.accounts.update(main.id, { institution_id: north.id })).institution_id).toBe(north.id);
    expect(startBalancesOf(services, main.id)).toEqual([EUR]);
  });

  it('an account of Cash and a closed account take start balances', () => {
    const services = newServices();
    const fio = addBank(services, 'Fio');
    const wallet = addAccount(services, { currency: 'EUR', start_balances: [EUR] });
    const old = addAccount(services, { institution_id: fio.id, name: 'Old', status: 'closed', start_balances: [USD] });
    expect(startBalancesOf(services, wallet.id)).toEqual([EUR]);
    expect(startBalancesOf(services, old.id)).toEqual([USD]);
  });

  describe('files', () => {
    const START = ['start_date', 'start_amount', 'start_currency'];
    const COLUMNS = ['institution', 'name', 'currency', ...START] as AccountField[];

    it('export with a start column writes a row per start balance and one row for an account without them', () => {
      const services = newServices();
      const wise = addBank(services, 'Wise');
      addAccount(services, { institution_id: wise.id, name: 'Main', start_balances: [USD, EUR] });
      addAccount(services, { institution_id: wise.id, name: 'Plain', currency: 'CZK' });
      expect(unwrap(services.accounts.export({ sortBy: 'id' }, COLUMNS))).toEqual([
        COLUMNS,
        ['Wise', 'Main', 'Multi-currency', '2023-06-01', '1200', 'EUR'],
        ['Wise', 'Main', 'Multi-currency', '2023-09-14', '300', 'USD'],
        ['Wise', 'Plain', 'CZK', '', '', ''],
      ]);
      expect(services.accounts.describe().exportColumns).toEqual(expect.arrayContaining(START));
      expect(services.accounts.describe().importFields.optional).toEqual(expect.arrayContaining(START));
    });

    it('export without a start column writes one row per account', () => {
      const services = newServices();
      addAccount(services, { start_balances: [USD, EUR] });
      const columns = ['name', 'currency'] as AccountField[];
      expect(unwrap(services.accounts.export({}, columns))).toEqual([columns, ['Wallet', 'Multi-currency']]);
    });

    it('import adds an account with its start balance, and a second row of it adds another currency', () => {
      const services = newServices();
      addBank(services, 'Wise');
      const result = services.accounts.import([
        COLUMNS,
        ['Wise', 'Main', '', '2023-06-01', '1200', 'EUR'],
        ['Wise', 'Main', '', '2023-09-14', '300.5', 'usd'],
        ['Wise', 'Plain', 'CZK', '', '', ''],
      ]);
      expect([result.imported, result.updated, result.duplicates, result.failed]).toEqual([3, 0, 0, 0]);
      const [main, plain] = services.accounts.list({ sortBy: 'id' }).items;
      expect(main.start_balances).toEqual([EUR, { date: '2023-09-14', amount: 300.5, currency: 'USD' }]);
      expect(plain.start_balances).toEqual([]);
    });

    it('import adds a start balance to a stored account, updates a changed one, and skips one that brings nothing new', () => {
      const services = newServices();
      const wise = addBank(services, 'Wise');
      const main = addAccount(services, { institution_id: wise.id, name: 'Main', start_balances: [EUR] });
      const result = services.accounts.import([
        COLUMNS,
        ['Wise', 'Main', '', '2023-06-01', '1200.00', 'EUR'],
        ['Wise', 'Main', '', '2023-09-14', '300', 'USD'],
        ['Wise', 'Main', '', '', '', ''],
      ]);
      expect([result.imported, result.updated, result.duplicates, result.failed]).toEqual([1, 0, 2, 0]);
      expect(startBalancesOf(services, main.id)).toEqual([EUR, USD]);

      const changed = services.accounts.import([COLUMNS, ['Wise', 'Main', '', '2023-07-01', '900', 'EUR']]);
      expect([changed.imported, changed.updated, changed.duplicates]).toEqual([0, 1, 0]);
      expect(startBalancesOf(services, main.id)).toEqual([{ date: '2023-07-01', amount: 900, currency: 'EUR' }, USD]);
      expect(services.accounts.list().items).toHaveLength(1);
    });

    it('a blank start currency is the currency of the account, and is required on a multi-currency account', () => {
      const services = newServices();
      const fio = addBank(services, 'Fio');
      const stored = addAccount(services, { institution_id: fio.id, name: 'Stored', currency: 'CZK' });
      const result = services.accounts.import([
        COLUMNS,
        ['Fio', 'Main', 'CZK', '2024-01-01', '12500', ''],
        // The file does not repeat the currency of a stored account.
        ['Fio', 'Stored', '', '2024-01-01', '10', ''],
        ['Fio', 'Multi', '', '2024-01-01', '10', ''],
      ]);
      expect([result.imported, result.failed]).toEqual([2, 1]);
      expect(reasons(result)[0]).toBe('Start Currency is required for a multi-currency account');
      const [, main] = services.accounts.list({ sortBy: 'id' }).items;
      expect(main.start_balances).toEqual([{ date: '2024-01-01', amount: 12500, currency: 'CZK' }]);
      expect(startBalancesOf(services, stored.id)).toEqual([{ date: '2024-01-01', amount: 10, currency: 'CZK' }]);
    });

    it('a row with a start date and no start amount, or the other way, fails', () => {
      const services = newServices();
      addBank(services, 'Wise');
      const result = services.accounts.import([
        COLUMNS,
        ['Wise', 'A', '', '2023-06-01', '', 'EUR'],
        ['Wise', 'B', '', '', '5', 'EUR'],
        ['Wise', 'C', '', '', '', 'EUR'],
      ]);
      expect(reasons(result)).toEqual([
        'Start Amount is required with a start balance',
        'Start Date is required with a start balance',
        'Start Date is required with a start balance; Start Amount is required with a start balance',
      ]);
      expect(services.accounts.list().items).toEqual([]);
    });

    it('a row that fails on its start balance does not keep its account number from a later row', () => {
      const services = newServices();
      addBank(services, 'Fio');
      const result = services.accounts.import([
        ['institution', 'name', 'account_number', 'currency', ...START] as AccountField[],
        ['Fio', 'Wrong', '4711223344/2010', 'CZK', '2024-01-01', '', ''],
        ['Fio', 'Main', '4711223344/2010', 'CZK', '', '', ''],
      ]);
      expect(reasons(result)).toEqual(['Start Amount is required with a start balance']);
      expect(services.accounts.list().items.map((account) => account.name)).toEqual(['Main']);
    });

    it('a row whose start balance is in another currency than its account fails with the reason', () => {
      const services = newServices();
      const fio = addBank(services, 'Fio');
      addAccount(services, { institution_id: fio.id, name: 'Stored', currency: 'CZK' });
      const result = services.accounts.import([
        COLUMNS,
        ['Fio', 'Main', 'CZK', '2024-01-01', '10', 'EUR'],
        ['Fio', 'Stored', '', '2024-01-01', '10', 'EUR'],
      ]);
      expect(reasons(result)).toEqual([
        'Start balance must be in CZK, the currency of its account',
        'Start balance must be in CZK, the currency of its account',
      ]);
      expect(services.accounts.list().items).toHaveLength(1);
    });

    it('an exported file with start balances is imported back as is', () => {
      const services = newServices();
      const wise = addBank(services, 'Wise');
      addAccount(services, { institution_id: wise.id, name: 'Main', start_balances: [USD, EUR] });
      addAccount(services, {
        name: 'Wallet',
        currency: 'UAH',
        start_balances: [{ date: '2025-03-01', amount: -4000.5, currency: 'UAH' }],
      });
      const { exportColumns, importFields } = services.accounts.describe();
      // The columns Export All writes: those an import reads.
      const read = [...importFields.required, ...importFields.optional];
      const columns = exportColumns.filter((column) => read.includes(column)) as AccountField[];
      expect(columns).toEqual(expect.arrayContaining(START));
      const file = unwrap(services.accounts.export({ sortBy: 'id' }, columns));

      const other = newServices();
      addBank(other, 'Wise');
      const result = other.accounts.import(file);
      expect([result.imported, result.failed]).toEqual([3, 0]);
      expect(unwrap(other.accounts.export({ sortBy: 'id' }, columns))).toEqual(file);
      const again = other.accounts.import(file);
      expect([again.imported, again.updated, again.duplicates]).toEqual([0, 0, 3]);
    });
  });
});
