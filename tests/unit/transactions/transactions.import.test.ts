import { describe, it, expect } from 'vitest';
import { addAccount, addBank, HEADER, importInto, oneStep, picked, row, setup, stored, errorOf } from './helpers';
import { unwrap } from '../helpers';
import { NOW } from '../rates/helpers';
import { bankSetup } from '../approvals/helpers';

describe('TransactionService.importStatement', () => {
  it('stores the rows on the account with the signed amount, the currency, and the bank values', () => {
    const { services, mono, black } = setup();
    const header = [...HEADER, 'bank_status', 'bank_counterparty', 'bank_balance_after'];
    const result = importInto(services, mono.id, black.id, [
      header,
      [...row({ original_amount: '-12.50', bank_transaction_id: 'T1' }), 'Done', 'Cafe', '87.5'],
      [...row({ date: '2026-03-11', original_amount: '100', bank_description: 'Salary' }), '', '', ''],
    ]);
    expect([result.imported, result.failed, result.duplicates]).toEqual([2, 0, 0]);
    expect(stored(services)).toEqual([
      expect.objectContaining({
        date: '2026-03-10',
        original_amount: -12.5,
        original_currency: 'EUR',
        account_id: black.id,
        bank_description: 'Coffee',
        bank_transaction_id: 'T1',
        bank_status: 'Done',
        bank_counterparty: 'Cafe',
        bank_balance_after: 87.5,
        time: null,
        institution_id: mono.id,
        institution_name: 'Monobank',
        account_name: 'Black',
        account_number: '26201234',
        iban: null,
        account_currency: 'EUR',
        account_status: 'active',
      }),
      expect.objectContaining({
        date: '2026-03-11',
        original_amount: 100,
        bank_description: 'Salary',
        bank_transaction_id: null,
        bank_status: null,
      }),
    ]);
  });

  it('an import of rows with and without an id answers and stores each with its own values and its row of the file', () => {
    const { services, mono, black } = setup();
    const rows = Array.from({ length: 1_200 }, (_, n) =>
      row({
        original_amount: String(n + 1),
        bank_description: n % 5 === 0 ? '' : `Payment ${n}`,
        bank_transaction_id: n % 3 === 0 ? `T${n}` : '',
      }),
    );
    const result = importInto(services, mono.id, black.id, [HEADER, ...rows]);
    expect([result.imported, result.failed, result.duplicates]).toEqual([1_200, 0, 0]);

    const items = services.transactions
      .list({ size: 2_000 })
      .items.sort((a, b) => a.original_amount - b.original_amount);
    expect(items.map((item) => [item.original_amount, item.bank_description, item.bank_transaction_id])).toEqual(
      rows.map((each) => [Number(each[1]), each[3] || null, each[4] || null]),
    );
    // The history of each names its row of the file, so the answer of the write went to the right one.
    const places = items.map((item) => services.statements.historyOf(item.id).map((entry) => entry.row));
    expect(places).toEqual(rows.map((_, n) => [n + 1]));
  });

  it('reads a date with a short month name, with or without a time', () => {
    const { services, mono, black } = setup();
    const result = importInto(services, mono.id, black.id, [
      HEADER,
      row({ date: '12 Feb 2024' }),
      row({ date: '1 Mar 2024 09:30' }),
      row({ date: '5 May 2024' }),
    ]);
    expect([result.imported, result.failed]).toEqual([3, 0]);
    expect(picked(services, ['date', 'time'])).toEqual([
      { date: '2024-02-12', time: null },
      { date: '2024-03-01', time: '09:30:00' },
      { date: '2024-05-05', time: null },
    ]);
  });

  it('an account of another institution or an id of no account rejects the import; a closed account is taken', () => {
    const { services, mono, black } = setup();
    const privat = addBank(services, 'Privatbank');
    const other = addAccount(services, { institution_id: privat.id, name: 'Gold' });
    const file = [HEADER, row()];
    const options = { institution_id: mono.id, file_name: 'statement.csv' };
    const wrong = services.transactions.importStatement(oneStep(file), { ...options, account_id: other.id });
    expect(wrong.ok ? 'ok' : wrong.issues.map((issue) => issue.field)).toEqual(['account_id']);
    const missing = services.transactions.importStatement(oneStep(file), { ...options, account_id: 999 });
    expect(missing.ok ? 'ok' : missing.issues.map((issue) => issue.field)).toEqual(['account_id']);
    expect(stored(services)).toEqual([]);
    unwrap(services.accounts.update(black.id, { status: 'closed' }));
    expect(importInto(services, mono.id, black.id, file).imported).toBe(1);
  });

  it('a row without a currency takes the one of its account; on a multi-currency account it fails', () => {
    const { services, mono, black, main } = setup();
    const onCard = importInto(services, mono.id, black.id, [HEADER, row({ original_currency: '' })]);
    expect([onCard.imported, onCard.failed]).toEqual([1, 0]);
    const onMain = importInto(services, mono.id, main.id, [HEADER, row({ original_currency: '' })]);
    expect([onMain.imported, onMain.failed]).toEqual([0, 1]);
    expect(errorOf(onMain.failedRows, 1)).toBe('Currency is required');
    const other = importInto(services, mono.id, black.id, [HEADER, row({ original_currency: 'USD' })]);
    expect([other.imported, other.failed]).toEqual([0, 1]);
    expect(errorOf(other.failedRows, 1)).toBe('EUR Account is selected');
    expect(picked(services, ['account_id', 'original_currency'])).toEqual([
      { account_id: black.id, original_currency: 'EUR' },
    ]);
  });

  it('keeps the asset, quantity, and price from the file of any institution', () => {
    const { services, mono, main } = setup();
    const ibkr = unwrap(services.institutions.create({ name: 'IBKR', kind: 'broker', code: 'IBKR' }));
    const brokerage = addAccount(services, { institution_id: ibkr.id, name: 'Margin', currency: 'EUR' });
    const header = [...HEADER, 'bank_asset', 'bank_quantity', 'bank_price'];
    importInto(services, ibkr.id, brokerage.id, [header, [...row({ original_amount: '-200' }), 'VWCE', '2', '100']]);
    importInto(services, mono.id, main.id, [header, [...row({ original_amount: '-50' }), 'USDT', '50', '1']]);
    expect(picked(services, ['account_id', 'bank_asset', 'bank_quantity', 'bank_price'])).toEqual([
      { account_id: brokerage.id, bank_asset: 'VWCE', bank_quantity: 2, bank_price: 100 },
      { account_id: main.id, bank_asset: 'USDT', bank_quantity: 50, bank_price: 1 },
    ]);
  });

  it('an own file of transactions keeps rows without a quantity next to trades', () => {
    const { services } = setup();

    const result = services.transactions.import([
      [...HEADER, 'institution', 'account', 'account_number', 'bank_asset', 'bank_quantity'],
      [...row({ bank_description: 'Bought' }), 'Monobank', 'Black', '1234', 'VWCE', '10'],
      [...row({ bank_description: 'Dividend' }), 'Monobank', 'Black', '1234', 'VWCE', ''],
      [...row({ bank_description: 'Deposit' }), 'Monobank', 'Black', '1234', '', ''],
    ]);

    expect([result.imported, result.failed]).toEqual([3, 0]);
    expect(picked(services, ['bank_description', 'bank_asset', 'bank_quantity'])).toEqual([
      { bank_description: 'Bought', bank_asset: 'VWCE', bank_quantity: 10 },
      { bank_description: 'Dividend', bank_asset: 'VWCE', bank_quantity: null },
      { bank_description: 'Deposit', bank_asset: null, bank_quantity: null },
    ]);
  });

  it('takes the time from its own column, or else from a date cell with a time', () => {
    const { services, mono, black } = setup();
    importInto(services, mono.id, black.id, [
      [...HEADER, 'time'],
      [...row(), '9:05 PM'],
    ]);
    importInto(services, mono.id, black.id, [HEADER, row({ date: '10.03.2026 17:44:31' })], {
      dateFormat: 'DD.MM.YYYY',
    });
    importInto(services, mono.id, black.id, [HEADER, row({ date: '2026-03-09' })]);
    expect(picked(services, ['date', 'time'])).toEqual([
      { date: '2026-03-10', time: '21:05:00' },
      { date: '2026-03-10', time: '17:44:31' },
      { date: '2026-03-09', time: null },
    ]);
  });

  it('a time column takes only a time alone; another cell fails its row', () => {
    const { services, mono, black } = setup();
    const result = importInto(services, mono.id, black.id, [
      [...HEADER, 'time'],
      [...row(), 'not-a-time 12:30'],
      [...row({ bank_description: 'Tea' }), '24.12.2025 17:44:31'],
      [...row({ bank_description: 'Cake' }), '12:30'],
    ]);
    expect([result.imported, result.failed]).toEqual([1, 2]);
    expect(errorOf(result.failedRows, 1)).toBe('Invalid time: not-a-time 12:30. Cannot recognize the time format');
    expect(errorOf(result.failedRows, 2)).toBe('Invalid time: 24.12.2025 17:44:31. Cannot recognize the time format');
    expect(picked(services, ['bank_description', 'time'])).toEqual([{ bank_description: 'Cake', time: '12:30:00' }]);
  });

  it('reads the counterparty amount with its currency, keeps the external commission as written; an amount needs its currency', () => {
    const { services, mono, black } = setup();
    const header = [...HEADER, 'bank_counterparty_amount', 'bank_external_commission', 'bank_original_amount'];
    const result = importInto(
      services,
      mono.id,
      black.id,
      [
        header,
        [...row({ original_amount: '-3500,00' }), '3762,00 USD', '17,67 USD, 4,06 USD', ''],
        [...row({ original_amount: '-10,00', bank_description: 'Book' }), '', '', '-11,00'],
      ],
      { numberFormat: { decimal: ',', group: '' } },
    );
    expect([result.imported, result.failed]).toEqual([1, 1]);
    expect(errorOf(result.failedRows, 1)).toBe('Bank original currency must be set with Bank original amount');
    expect(
      picked(services, ['bank_counterparty_amount', 'bank_counterparty_currency', 'bank_external_commission']),
    ).toEqual([
      {
        bank_counterparty_amount: 3762,
        bank_counterparty_currency: 'USD',
        bank_external_commission: '17,67 USD, 4,06 USD',
      },
    ]);
  });

  it('a counterparty amount takes no currency from the external commission; without its own the row fails', () => {
    const { services, mono, black } = setup();
    const header = [...HEADER, 'bank_counterparty_amount', 'bank_external_commission'];
    const result = importInto(services, mono.id, black.id, [
      header,
      [...row(), '100 USD', '5 EUR'],
      [...row({ bank_description: 'Tea' }), '100', '5 USD'],
    ]);
    expect([result.imported, result.failed]).toEqual([1, 1]);
    expect(errorOf(result.failedRows, 1)).toBe('Bank counterparty currency must be set with Bank counterparty amount');
    expect(
      picked(services, ['bank_counterparty_amount', 'bank_counterparty_currency', 'bank_external_commission']),
    ).toEqual([
      { bank_counterparty_amount: 100, bank_counterparty_currency: 'USD', bank_external_commission: '5 EUR' },
    ]);
  });

  it('an empty counterparty amount cell with a counterparty currency fails its row with the reason', () => {
    const { services, mono, black } = setup();
    const header = [...HEADER, 'bank_counterparty_amount', 'bank_counterparty_currency'];
    const result = importInto(services, mono.id, black.id, [
      header,
      [...row(), '', 'USD'],
      [...row({ bank_description: 'Tea' }), ' ', 'USD'],
    ]);
    expect([result.imported, result.failed]).toEqual([0, 2]);
    expect(errorOf(result.failedRows, 1)).toBe('Bank counterparty amount must be set with Bank counterparty currency');
    expect(errorOf(result.failedRows, 2)).toBe('Bank counterparty amount must be set with Bank counterparty currency');
  });

  it('stores an empty or blank text cell as no value', () => {
    const { services, mono, black } = setup();
    const header = [...HEADER, 'bank_reference', 'bank_status', 'bank_category', 'bank_counterparty'];
    importInto(services, mono.id, black.id, [header, [...row({ bank_description: ' ' }), '', '   ', '\t', '']]);
    expect(
      picked(services, ['bank_description', 'bank_transaction_id', 'bank_reference', 'bank_status', 'bank_category']),
    ).toEqual([
      {
        bank_description: null,
        bank_transaction_id: null,
        bank_reference: null,
        bank_status: null,
        bank_category: null,
      },
    ]);
    expect(services.transactions.list({ size: 10 }).items[0].bank_counterparty).toBeNull();
  });

  it('reads a cell of a dash alone as no value, in any column', () => {
    const { services, mono, black } = setup();
    const header = [
      ...HEADER,
      'bank_exchange_rate',
      'bank_commission_amount',
      'bank_external_commission',
      'bank_status',
    ];
    const result = importInto(services, mono.id, black.id, [
      header,
      [...row({ bank_transaction_id: '—' }), '—', '-', '–', ' − '],
    ]);
    expect([result.imported, result.failed]).toEqual([1, 0]);
    expect(
      picked(services, [
        'bank_transaction_id',
        'bank_exchange_rate',
        'bank_commission_amount',
        'bank_external_commission',
        'bank_status',
      ]),
    ).toEqual([
      {
        bank_transaction_id: null,
        bank_exchange_rate: null,
        bank_commission_amount: null,
        bank_external_commission: null,
        bank_status: null,
      },
    ]);
  });

  it('fails a row whose amount cell writes a currency the catalog does not have', () => {
    const { services, mono, black } = setup();
    const header = [...HEADER, 'bank_counterparty_amount', 'bank_commission_amount'];
    const result = importInto(services, mono.id, black.id, [
      header,
      [...row({ bank_description: 'Fee word' }), '10.00 FEE', ''],
      [...row({ bank_description: 'Commission' }), '', '5 XYZ'],
      [...row({ bank_description: 'Known' }), '100 USD', '1 EUR'],
    ]);
    expect([result.imported, result.failed]).toEqual([1, 2]);
    expect(errorOf(result.failedRows, 1)).toBe('Unsupported currency: FEE');
    expect(errorOf(result.failedRows, 2)).toBe('Unsupported currency: XYZ');
    expect(picked(services, ['bank_description', 'bank_counterparty_currency', 'bank_commission_currency'])).toEqual([
      { bank_description: 'Known', bank_counterparty_currency: 'USD', bank_commission_currency: 'EUR' },
    ]);
  });

  it('keeps the variable, constant, and specific symbols as written, with their leading zeros', () => {
    const { services, mono, black } = setup();
    const header = [...HEADER, 'bank_variable_symbol', 'bank_constant_symbol', 'bank_specific_symbol'];
    importInto(services, mono.id, black.id, [header, [...row(), '0012026', '0308', '77']]);
    expect(picked(services, ['bank_variable_symbol', 'bank_constant_symbol', 'bank_specific_symbol'])).toEqual([
      { bank_variable_symbol: '0012026', bank_constant_symbol: '0308', bank_specific_symbol: '77' },
    ]);
  });

  it('keeps the exchange rate, the transaction type, and the commission description and type as written', () => {
    const { services, mono, black } = setup();
    const header = [
      ...HEADER,
      'bank_exchange_rate',
      'bank_transaction_type',
      'bank_commission_description',
      'bank_commission_type',
    ];
    importInto(services, mono.id, black.id, [header, [...row(), '41.25', 'Top-up', 'Card fee', 'OUR']]);
    expect(
      picked(services, [
        'bank_exchange_rate',
        'bank_transaction_type',
        'bank_commission_description',
        'bank_commission_type',
      ]),
    ).toEqual([
      {
        bank_exchange_rate: 41.25,
        bank_transaction_type: 'Top-up',
        bank_commission_description: 'Card fee',
        bank_commission_type: 'OUR',
      },
    ]);
  });

  it('reads the commission with the currency of its cell or column, and leaves the currency empty when none is given', () => {
    const { services, mono, black } = setup();
    const header = [...HEADER, 'bank_commission_amount', 'bank_commission_currency'];
    const result = importInto(
      services,
      mono.id,
      black.id,
      [
        header,
        [...row({ bank_description: 'Cell' }), '5,00 USD', ''],
        [...row({ bank_description: 'Column' }), '2,50', 'EUR'],
        [...row({ bank_description: 'None' }), '1,00', ''],
        [...row({ bank_description: 'Currency only' }), '', 'EUR'],
      ],
      { numberFormat: { decimal: ',', group: '' } },
    );
    expect([result.imported, result.failed]).toEqual([3, 1]);
    expect(errorOf(result.failedRows, 1)).toBe('Bank commission amount must be set with Bank commission currency');
    expect(picked(services, ['bank_description', 'bank_commission_amount', 'bank_commission_currency'])).toEqual([
      { bank_description: 'Cell', bank_commission_amount: 5, bank_commission_currency: 'USD' },
      { bank_description: 'Column', bank_commission_amount: 2.5, bank_commission_currency: 'EUR' },
      { bank_description: 'None', bank_commission_amount: 1, bank_commission_currency: null },
    ]);
  });

  it('reports a failed row with its reason under the header of the file and stores the valid ones', () => {
    const { services, mono, black } = setup();
    const header = ['Date', 'Amount', 'Note'];
    const result = importInto(
      services,
      mono.id,
      black.id,
      [header, ['2026-03-10', '5', 'ok'], ['2026-03-11', 'abc', 'bad']],
      { columns: { Date: 'date', Amount: 'original_amount', Note: 'bank_description' } },
    );
    expect([result.imported, result.failed]).toEqual([1, 1]);
    expect(result.failedRows).toEqual([
      ['Date', 'Amount', 'Note', 'Error'],
      ['2026-03-11', 'abc', 'bad', 'Invalid original_amount: abc. Cannot recognize the number format'],
    ]);
    expect(picked(services, ['bank_description'])).toEqual([{ bank_description: 'ok' }]);
  });

  it('keeps an external commission without a counterparty amount', () => {
    const { services, mono, black } = setup();
    const header = [...HEADER, 'bank_counterparty_amount', 'bank_external_commission'];
    const result = importInto(services, mono.id, black.id, [header, [...row(), '', '20,00 USD, 0,00 USD, 0,00 USD']]);
    expect([result.imported, result.failed]).toEqual([1, 0]);
    expect(picked(services, ['bank_counterparty_amount', 'bank_external_commission'])).toEqual([
      { bank_counterparty_amount: null, bank_external_commission: '20,00 USD, 0,00 USD, 0,00 USD' },
    ]);
  });

  it('the export of Transactions offers neither utc_datetime nor statement_position', () => {
    const { services } = setup();
    const { exportColumns } = services.transactions.describe();
    expect(exportColumns.slice(0, 2)).toEqual(['date', 'time']);
    expect(exportColumns).not.toContain('utc_datetime');
    expect(exportColumns).not.toContain('statement_position');
  });
});

describe('TransactionService.importStatement: the date is not in the future', () => {
  /** The UTC date and time of the clock of the tests, moved by seconds. */
  const at = (seconds: number) => {
    const iso = new Date(NOW.getTime() + seconds * 1000).toISOString();
    return { date: iso.slice(0, 10), time: iso.slice(11, 19) };
  };
  /** The local date of the clock of the tests, moved by days. */
  const day = (days: number) => {
    const moved = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() + days);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${moved.getFullYear()}-${pad(moved.getMonth() + 1)}-${pad(moved.getDate())}`;
  };
  const TIMED = [...HEADER, 'time'];

  it('a row with a time whose moment is after now fails on time, and one a minute before now is stored', () => {
    const { services, mono, black } = setup();
    const after = at(60);
    const before = at(-60);
    const result = importInto(services, mono.id, black.id, [
      TIMED,
      [...row({ date: after.date, bank_description: 'After' }), after.time],
      [...row({ date: before.date, bank_description: 'Before' }), before.time],
    ]);
    expect([result.imported, result.failed]).toEqual([1, 1]);
    expect(errorOf(result.failedRows, 1)).toMatch(/^Time cannot be in the future/);
    expect(picked(services, ['bank_description'])).toEqual([{ bank_description: 'Before' }]);
  });

  it('a row without a time dated tomorrow is stored, and one dated the day after tomorrow fails on date', () => {
    const { services, mono, black } = setup();
    const result = importInto(services, mono.id, black.id, [
      HEADER,
      row({ date: day(1), bank_description: 'Tomorrow' }),
      row({ date: day(2), bank_description: 'Later' }),
    ]);
    expect([result.imported, result.failed]).toEqual([1, 1]);
    expect(errorOf(result.failedRows, 1)).toBe(`Date cannot be in the future: ${day(2)}`);
    expect(picked(services, ['bank_description'])).toEqual([{ bank_description: 'Tomorrow' }]);
  });

  it('the result of an import counts the transactions whose review of the bank it opened', () => {
    const { approved, bank } = bankSetup();
    approved(
      { id: 'T1', description: 'SILPO' },
      { id: 'T2', description: 'SILPO' },
      { id: 'T3', description: 'SILPO' },
    );

    expect(bank({ id: 'T1', description: 'UBER' }, { id: 'T2', description: 'UBER' }).reviewed).toBe(2);
    expect(bank({ id: 'T2', description: 'UBER 2' }, { id: 'T3', description: 'Bolt' }).reviewed).toBe(0);
    expect(bank({ id: 'T4', description: 'UBER' }).reviewed).toBe(0);
  });
});
