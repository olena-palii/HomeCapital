import { describe, it, expect } from 'vitest';
import { addExchangeAccount, bothSides, checkSetup, names, statement, unwrap, YEAR_2025 } from './helpers';

describe('BalanceCheckService.list', () => {
  it('a row is an account and a currency with its balance on the last day and the date of its last transaction', () => {
    const { rows, black, bank, start, transaction } = checkSetup();
    start(black.id, '2025-01-01', 100);
    transaction(black.id, '2025-03-04', 40);
    expect(rows({ period: YEAR_2025 })).toEqual([
      {
        account_id: black.id,
        account_name: 'Black',
        account_number: null,
        iban: null,
        account_currency: null,
        account_status: 'active',
        institution_id: bank.id,
        institution_name: 'Monobank',
        institution_kind: 'bank',
        currency: 'EUR',
        balance: 140,
        last_transaction: '2025-03-04',
        written: null,
        written_on: null,
        on_that_day: null,
        difference: null,
        coverage: 'partly',
      },
    ]);
  });

  it('the balance of an account counts the other sides a bank statement wrote on it', () => {
    const { services, rows, black, transaction } = checkSetup();
    const spot = addExchangeAccount(services);
    bothSides(services, black.id, spot.id, '2025-02-01', '2025-03-31', 200);
    transaction(spot.id, '2025-02-01', -150);
    expect(rows({ period: YEAR_2025, account_id: [spot.id] })).toMatchObject([
      { balance: 50, last_transaction: '2025-02-01' },
    ]);
  });

  it('an account with a start balance, with a transaction, or with only a written balance is a row; an account with none of them is not', () => {
    const { rows, black, wallet, account, start, transaction, written } = checkSetup();
    const noted = account({ name: 'Noted' });
    account({ name: 'Empty' });
    start(black.id, '2025-01-01', 100);
    transaction(wallet.id, '2025-03-04', 40);
    written(noted.id, '2025-05-01', 7);
    const listed = rows();
    expect(names(listed)).toEqual(['Cash Wallet EUR', 'Monobank Black EUR', 'Monobank Noted EUR']);
    expect(listed[2]).toMatchObject({ balance: 0, last_transaction: null, written: 7, difference: -7 });
  });

  it('a multi-currency account has a row per currency', () => {
    const { rows, black, start, transaction, written } = checkSetup();
    start(black.id, '2025-01-01', 100);
    transaction(black.id, '2025-03-04', 40, 'USD');
    written(black.id, '2025-05-01', 7, 'CZK');
    expect(names(rows())).toEqual(['Monobank Black CZK', 'Monobank Black EUR', 'Monobank Black USD']);
  });

  it('a closed account is a row by the same rule', () => {
    const { services, rows, black, transaction } = checkSetup();
    transaction(black.id, '2025-03-04', 40);
    unwrap(services.accounts.update(black.id, { status: 'closed' }));
    expect(rows()).toMatchObject([{ account_name: 'Black', account_status: 'closed', balance: 40 }]);
  });

  it('the last day is the end of the period, and today when the period ends later', () => {
    const { rows, black, transaction } = checkSetup();
    transaction(black.id, '2025-12-31', 1);
    transaction(black.id, '2026-01-01', 10);
    transaction(black.id, '2026-03-15', 100);
    expect(rows({ period: YEAR_2025 })).toMatchObject([{ balance: 1, last_transaction: '2025-12-31' }]);
    expect(rows({ period: { from: '2026-01-01', to: '2026-12-31' } })).toMatchObject([
      { balance: 111, last_transaction: '2026-03-15' },
    ]);
  });

  it('without a period the last day is today', () => {
    const { rows, black, written, transaction } = checkSetup();
    transaction(black.id, '2024-01-01', 1);
    transaction(black.id, '2026-03-15', 100);
    written(black.id, '2026-03-15', 5);
    expect(rows()).toMatchObject([{ balance: 101, written_on: '2026-03-15' }]);
  });

  it('a transaction, a start balance, and a written balance after the last day are not read', () => {
    const { rows, black, wallet, account, start, transaction, written } = checkSetup();
    const later = account({ name: 'Later' });
    transaction(black.id, '2025-06-01', 40);
    transaction(black.id, '2026-01-02', 9999);
    written(black.id, '2026-01-02', 9999);
    start(wallet.id, '2026-01-01', 9999);
    written(later.id, '2026-01-01', 9999);
    expect(rows({ period: YEAR_2025 })).toMatchObject([
      { account_name: 'Black', balance: 40, last_transaction: '2025-06-01', written: null },
    ]);
  });

  it('Written is the written balance of the latest date up to the last day, with its date', () => {
    const { rows, black, transaction, written } = checkSetup();
    transaction(black.id, '2025-01-01', 40);
    written(black.id, '2025-03-31', 10);
    written(black.id, '2025-09-30', 30);
    written(black.id, '2025-06-30', 20);
    written(black.id, '2026-01-31', 9999);
    expect(rows({ period: YEAR_2025 })).toMatchObject([{ written: 30, written_on: '2025-09-30' }]);
  });

  it('written balances of one date are summed', () => {
    const { rows, black, written } = checkSetup();
    written(black.id, '2025-09-30', 30.1);
    written(black.id, '2025-09-30', 0.2);
    expect(rows()).toMatchObject([{ written: 30.3, written_on: '2025-09-30' }]);
  });

  it('written balances of one date are summed before rounding, so the row and the details agree', () => {
    const { checks, black, transaction, written } = checkSetup();
    transaction(black.id, '2025-03-01', 0.01);
    written(black.id, '2025-03-01', 0.005);
    written(black.id, '2025-03-01', 0.005);
    const [row] = checks.list().items;
    const details = unwrap(checks.details(black.id, 'EUR'));
    expect(row).toMatchObject({ written: 0.01, difference: 0 });
    expect(details.written[0].difference).toBe(row.difference);
  });

  it('On that day is the balance on the date of the written balance, not on the last day', () => {
    const { rows, black, start, transaction, written } = checkSetup();
    start(black.id, '2025-01-01', 100);
    transaction(black.id, '2025-03-01', 50);
    transaction(black.id, '2025-08-01', 1000);
    written(black.id, '2025-03-01', 150);
    expect(rows({ period: YEAR_2025 })).toMatchObject([{ balance: 1150, on_that_day: 150, difference: 0 }]);
  });

  it('Difference is On that day less Written, at two decimals', () => {
    const { rows, black, wallet, transaction, written } = checkSetup();
    transaction(black.id, '2025-03-01', 47150);
    written(black.id, '2025-03-01', 47000);
    transaction(wallet.id, '2025-03-01', 100);
    written(wallet.id, '2025-03-01', 100.004);
    expect(rows().map((row) => row.difference)).toEqual([0, 150]);
  });

  it('a row without a written balance has Written, Written on, On that day, and Difference empty', () => {
    const { rows, black, transaction } = checkSetup();
    transaction(black.id, '2025-03-01', 40);
    expect(rows()).toMatchObject([{ written: null, written_on: null, on_that_day: null, difference: null }]);
  });

  it('a row without a transaction has no date of a last transaction', () => {
    const { rows, black, start } = checkSetup();
    start(black.id, '2025-01-01', 100);
    expect(rows()).toMatchObject([{ balance: 100, last_transaction: null }]);
  });

  it('sorted by the institution, the account, then the currency', () => {
    const { services, rows, black, wallet, account, transaction } = checkSetup();
    const alpha = unwrap(services.institutions.create({ name: 'alpha bank', kind: 'bank' }));
    const ten = account({ name: 'Card 10', institution_id: alpha.id });
    const two = account({ name: 'card 2', institution_id: alpha.id });
    for (const id of [black.id, wallet.id, ten.id, two.id]) transaction(id, '2025-03-01', 1, 'USD');
    transaction(black.id, '2025-03-01', 1, 'CZK');
    expect(names(rows())).toEqual([
      'alpha bank card 2 USD',
      'alpha bank Card 10 USD',
      'Cash Wallet USD',
      'Monobank Black CZK',
      'Monobank Black USD',
    ]);
  });

  it('sorts by a column asked, amounts by their value and empty cells last', () => {
    const { rows, black, wallet, account, transaction, written } = checkSetup();
    const third = account({ name: 'Third' });
    transaction(black.id, '2025-03-01', 100);
    transaction(wallet.id, '2025-03-01', 9);
    transaction(third.id, '2025-03-01', -5);
    written(black.id, '2025-03-01', 20);
    written(third.id, '2025-03-01', 100);
    const balances = (options: Parameters<typeof rows>[0]) => rows(options).map((row) => row.balance);
    expect(balances({ sortBy: 'balance', sortOrder: 'asc' })).toEqual([-5, 9, 100]);
    expect(balances({ sortBy: 'balance', sortOrder: 'desc' })).toEqual([100, 9, -5]);
    const writtenCells = (sortOrder: 'asc' | 'desc') =>
      rows({ sortBy: 'written', sortOrder }).map((row) => row.written);
    expect(writtenCells('asc')).toEqual([20, 100, null]);
    expect(writtenCells('desc')).toEqual([100, 20, null]);
    expect(rows({ sortBy: 'account_name', sortOrder: 'desc' }).map((row) => row.account_name)).toEqual([
      'Wallet',
      'Third',
      'Black',
    ]);
    expect(rows({ sortBy: 'institution_name', sortOrder: 'asc' }).map((row) => row.institution_name)).toEqual([
      'Cash',
      'Monobank',
      'Monobank',
    ]);
  });

  it('the filters of institution, account, and status of the account limit the rows', () => {
    const { services, rows, bank, black, wallet, account, transaction } = checkSetup();
    const old = account({ name: 'Old' });
    for (const id of [black.id, wallet.id, old.id]) transaction(id, '2025-03-01', 1);
    unwrap(services.accounts.update(old.id, { status: 'closed' }));
    expect(names(rows({ institution_id: [bank.id] }))).toEqual(['Monobank Black EUR', 'Monobank Old EUR']);
    expect(names(rows({ account_id: [wallet.id] }))).toEqual(['Cash Wallet EUR']);
    expect(names(rows({ status: ['closed'] }))).toEqual(['Monobank Old EUR']);
    expect(rows({ institution_id: [], account_id: [], status: [] })).toHaveLength(3);
  });

  it('the filter of coverage limits the rows to the chosen statuses', () => {
    const { services, rows, black, wallet, account, start } = checkSetup();
    const half = account({ name: 'Half' });
    for (const id of [black.id, wallet.id, half.id]) start(id, '2025-01-01', 0);
    statement(services, black.id, '2025-01-01', '2025-12-31');
    statement(services, half.id, '2025-01-01', '2025-06-30');
    const period = YEAR_2025;
    expect(names(rows({ period, coverage: ['covered'] }))).toEqual(['Monobank Black EUR']);
    expect(names(rows({ period, coverage: ['partly', 'none'] }))).toEqual(['Cash Wallet EUR', 'Monobank Half EUR']);
    expect(rows({ period, coverage: [] })).toHaveLength(3);
  });

  it('With a difference leaves the rows whose difference is not 0.00', () => {
    const { rows, black, wallet, account, transaction, written } = checkSetup();
    const plain = account({ name: 'Plain' });
    for (const id of [black.id, wallet.id, plain.id]) transaction(id, '2025-03-01', 100);
    written(black.id, '2025-03-01', 100.004);
    written(wallet.id, '2025-03-01', 99);
    expect(names(rows({ with_difference: true }))).toEqual(['Cash Wallet EUR']);
    expect(rows({ with_difference: false })).toHaveLength(3);
  });

  it('search finds a row by the name of the account, its account number, its IBAN, and the name of its institution', () => {
    const { rows, wallet, account, transaction } = checkSetup();
    const savings = account({ name: 'Savings', account_number: '4711223344', iban: 'UA213223130000026007233566001' });
    transaction(wallet.id, '2025-03-01', 1);
    transaction(savings.id, '2025-03-01', 1);
    for (const search of ['savin', '71122', 'ua2132', 'MONOB'])
      expect(names(rows({ search }))).toEqual(['Monobank Savings EUR']);
    expect(rows({ search: 'nothing' })).toEqual([]);
  });

  it('pages the rows and gives the total of all of them', () => {
    const { checks, black, wallet, transaction } = checkSetup();
    transaction(black.id, '2025-03-01', 1);
    transaction(black.id, '2025-03-01', 1, 'USD');
    transaction(wallet.id, '2025-03-01', 1);
    const second = checks.list({ page: 2, size: 2 });
    expect(second.total).toBe(3);
    expect(names(second.items)).toEqual(['Monobank Black USD']);
  });

  it('a bad option is rejected as on the other lists', () => {
    const { checks } = checkSetup();
    expect(() => checks.list({ sortBy: 'foo' as never })).toThrow('Cannot sort by "foo". Sortable columns: ');
  });
});
