import { describe, it, expect } from 'vitest';
import { UNKNOWN_CATEGORY_ID } from '@services';
import { unwrap } from '../helpers';
import { newExpenseServices, categoryId } from './helpers';

const HEADER = ['date', 'original_amount', 'original_currency', 'category'];

describe('ExpenseService.import', () => {
  it('inserts rows with origin imported and converts them', () => {
    const services = newExpenseServices();
    unwrap(services.rates.create({ date: '2026-03-10', from_currency: 'EUR', to_currency: 'UAH', rate: 45 }));
    categoryId(services, 'Food');
    const result = services.expenses.import([HEADER, ['2026-03-10', '80', 'EUR', 'Food']]);
    expect(result).toMatchObject({ imported: 1, duplicates: 0, failed: 0 });
    const [row] = services.expenses.list({ currency: 'UAH' }).items;
    expect(row).toMatchObject({ original_amount: 80, amount: 3600, origin: 'imported' });
  });

  it('reads a cell of a dash alone as no value, in any column of any table', () => {
    const services = newExpenseServices();
    categoryId(services, 'Food');
    const result = services.expenses.import([
      [...HEADER, 'description'],
      ['2026-03-10', '5', 'EUR', 'Food', '—'],
      ['2026-03-11', '-', 'EUR', 'Food', 'Lunch'],
    ]);
    expect(result).toMatchObject({ imported: 1, failed: 1 });
    expect(result.failedRows[1]).toEqual(['2026-03-11', '-', 'EUR', 'Food', 'Lunch', 'Original amount is required']);
    expect(services.expenses.list({}).items[0].description).toBeNull();
  });

  it('matches category names by matchKey', () => {
    const services = newExpenseServices();
    const coffee = categoryId(services, 'Coffee');
    services.expenses.import([HEADER, ['2026-03-10', '3', 'EUR', 'coffee'], ['2026-03-11', '4', 'EUR', ' Coffees ']]);
    expect(services.expenses.list({}).items.map((e) => e.category_id)).toEqual([coffee, coffee]);
    expect(services.categories.list({}).total).toBe(1);
  });

  it('creates a missing category with defaults and origin imported, once per name', () => {
    const services = newExpenseServices();
    services.expenses.import([HEADER, ['2026-03-10', '3', 'EUR', 'Gym'], ['2026-03-11', '4', 'EUR', 'gyms']]);
    const created = services.categories.list({}).items;
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({
      name: 'Gym',
      mandatory: false,
      regular: false,
      origin: 'imported',
    });
    expect(created[0].color).toMatch(/^#[0-9a-f]{6}$/);
    expect(services.expenses.list({}).items.map((e) => e.category_id)).toEqual([created[0].id, created[0].id]);
  });

  it('does not create a category for a row that fails validation', () => {
    const services = newExpenseServices();
    const result = services.expenses.import([HEADER, ['2026-03-10', 'abc', 'EUR', 'Gym']]);
    expect(result.failed).toBe(1);
    expect(services.categories.list({}).total).toBe(0);
  });

  it('fails a row whose missing category cannot be created, with the category service reason', () => {
    const services = newExpenseServices();
    const result = services.expenses.import([HEADER, ['2026-03-10', '3', 'EUR', 'x'.repeat(101)]]);
    expect(result).toMatchObject({ imported: 0, failed: 1, created: {} });
    expect(result.failedRows[1]).toContainEqual(expect.stringMatching(/100/));
    expect(services.categories.list({}).total).toBe(0);
  });

  it('lists failed rows in file order, whether the category or the cells failed', () => {
    const services = newExpenseServices();
    const longName = 'x'.repeat(101);
    const result = services.expenses.import([
      HEADER,
      ['2026-03-10', '3', 'EUR', longName],
      ['2026-03-11', 'abc', 'EUR', 'Food'],
    ]);
    expect(result.failedRows.slice(1).map((row) => row[3])).toEqual([longName, 'Food']);
  });

  it('reports created categories', () => {
    const services = newExpenseServices();
    categoryId(services, 'Food');
    const result = services.expenses.import([
      HEADER,
      ['2026-03-10', '3', 'EUR', 'Food'],
      ['2026-03-10', '4', 'EUR', 'Gym'],
      ['2026-03-10', '5', 'EUR', 'Taxi'],
      ['2026-03-10', '6', 'EUR', 'gym'],
    ]);
    expect(result).toMatchObject({ imported: 4, created: { category: 2 } });
  });

  it('takes mandatory and regular from the category when the cells are blank or the columns are missing', () => {
    const services = newExpenseServices();
    unwrap(services.categories.create({ name: 'Rent', mandatory: true, regular: true }));
    services.expenses.import([
      [...HEADER, 'mandatory'],
      ['2026-03-10', '500', 'EUR', 'Rent', ''],
    ]);
    services.expenses.import([HEADER, ['2026-03-11', '500', 'EUR', 'Rent']]);
    expect(services.expenses.list({}).items.map((e) => [e.mandatory, e.regular])).toEqual([
      [true, true],
      [true, true],
    ]);
  });

  it('gives a row with a blank category the Unknown category and its flags', () => {
    const services = newExpenseServices();
    const result = services.expenses.import([HEADER, ['2026-03-10', '3', 'EUR', '']]);
    expect(result).toMatchObject({ imported: 1, failed: 0, created: {} });
    expect(services.expenses.list({}).items[0]).toMatchObject({
      category_id: UNKNOWN_CATEGORY_ID,
      mandatory: false,
      regular: false,
    });
  });

  it('gives a row naming Unknown the Unknown category without creating a category', () => {
    const services = newExpenseServices();
    const result = services.expenses.import([HEADER, ['2026-03-10', '3', 'EUR', 'unknown']]);
    expect(result).toMatchObject({ imported: 1, created: {} });
    expect(services.expenses.list({}).items[0].category_id).toBe(UNKNOWN_CATEGORY_ID);
    expect(services.categories.list({}).total).toBe(0);
  });

  it('with only the required columns imports every row', () => {
    const services = newExpenseServices();
    const result = services.expenses.import([
      HEADER,
      ['2026-03-10', '3', 'EUR', 'Food'],
      ['2026-03-11', '4', 'USD', 'Food'],
    ]);
    expect(result).toMatchObject({ imported: 2, failed: 0 });
  });

  it('with all columns imports every field', () => {
    const services = newExpenseServices();
    services.expenses.import([
      [...HEADER, 'mandatory', 'regular', 'description'],
      ['2026-03-10', '3.5', 'usd', 'Food', 'yes', 'no', 'Lunch'],
    ]);
    const [row] = services.expenses.list({}).items;
    expect(row).toMatchObject({
      date: '2026-03-10',
      original_amount: 3.5,
      original_currency: 'USD',
      mandatory: true,
      regular: false,
      description: 'Lunch',
    });
  });

  it.each([
    ['date', 'Date is required'],
    ['original_amount', 'Original amount is required'],
    ['original_currency', 'Original currency is required'],
  ])('without the %s column fails every row with "%s"', (missing, message) => {
    const services = newExpenseServices();
    const keep = HEADER.map((h, i) => [h, i] as const).filter(([h]) => h !== missing);
    const row = ['2026-03-10', '3', 'EUR', 'Food'];
    const result = services.expenses.import([
      keep.map(([h]) => h),
      keep.map(([, i]) => row[i]),
      keep.map(([, i]) => row[i]),
    ]);
    expect(result).toMatchObject({ imported: 0, failed: 2 });
    expect(result.failedRows.slice(1).map((r) => r[r.length - 1])).toEqual([message, message]);
  });

  it('without the category column gives every row the Unknown category', () => {
    const services = newExpenseServices();
    const result = services.expenses.import([
      ['date', 'original_amount', 'original_currency'],
      ['2026-03-10', '3', 'EUR'],
      ['2026-03-11', '4', 'EUR'],
    ]);
    expect(result).toMatchObject({ imported: 2, failed: 0 });
    expect(services.expenses.list({}).items.map((e) => e.category_id)).toEqual([
      UNKNOWN_CATEGORY_ID,
      UNKNOWN_CATEGORY_ID,
    ]);
  });

  it('ignores amount and currency columns', () => {
    const services = newExpenseServices();
    services.expenses.import([
      [...HEADER, 'amount', 'currency'],
      ['2026-03-10', '3', 'EUR', 'Food', '999', 'UAH'],
    ]);
    const [row] = services.expenses.list({ currency: 'EUR' }).items;
    expect(row).toMatchObject({ original_amount: 3, original_currency: 'EUR', amount: 3, currency: 'EUR' });
  });

  it('guesses the number format from the amount column when no format is given', () => {
    const services = newExpenseServices();
    const result = services.expenses.import([
      HEADER,
      ['2026-03-10', '1 234,5', 'EUR', 'Food'],
      ['2026-03-11', '12,75', 'EUR', 'Food'],
    ]);
    expect(result).toMatchObject({ imported: 2, failed: 0 });
    expect(
      services.expenses
        .list({})
        .items.map((e) => e.original_amount)
        .sort(),
    ).toEqual([12.75, 1234.5]);
  });

  it('imports a row with amount 0', () => {
    const services = newExpenseServices();
    const result = services.expenses.import([HEADER, ['2026-03-10', '0', 'EUR', 'Food']]);
    expect(result).toMatchObject({ imported: 1, failed: 0 });
    expect(services.expenses.list({}).items[0]).toMatchObject({ original_amount: 0 });
  });

  it('reads an amount with a minus or a minus sign as a refund', () => {
    const services = newExpenseServices();
    const result = services.expenses.import([
      HEADER,
      ['2026-03-10', '-3', 'EUR', 'Food'],
      ['2026-03-10', '\u22123', 'EUR', 'Food'],
    ]);
    expect(result).toMatchObject({ imported: 2, failed: 0 });
    expect(services.expenses.list().items.map((expense) => expense.original_amount)).toEqual([-3, -3]);
  });

  it('rejects a future date, an amount that is not a number, and an unknown currency per row', () => {
    const services = newExpenseServices();
    const result = services.expenses.import([
      HEADER,
      ['2026-03-16', '3', 'EUR', 'Food'],
      ['2026-03-10', 'three', 'EUR', 'Food'],
      ['2026-03-10', '3', 'XYZ', 'Food'],
      ['2026-03-10', '3', 'EUR', 'Food'],
    ]);
    expect(result).toMatchObject({ imported: 1, failed: 3 });
    expect(result.failedRows.slice(1).map((r) => r[4])).toEqual([
      'Date cannot be in the future: 2026-03-16',
      'Invalid original_amount: three. Cannot recognize the number format',
      'Unsupported currency: XYZ',
    ]);
  });

  it('rejects a row dated before 1999-01-01', () => {
    const services = newExpenseServices();
    const result = services.expenses.import([
      HEADER,
      ['1925-03-01', '3', 'EUR', 'Food'],
      ['1999-01-01', '3', 'EUR', 'Food'],
    ]);
    expect(result).toMatchObject({ imported: 1, failed: 1 });
    expect(result.failedRows[1][4]).toBe('Date cannot be before 1999-01-01');
  });

  it('reports a future date together with the other issues of the row', () => {
    const services = newExpenseServices();
    const result = services.expenses.import([HEADER, ['2026-03-16', 'three', 'EUR', 'Food']]);
    expect(result).toMatchObject({ imported: 0, failed: 1 });
    expect(result.failedRows[1][4]).toBe(
      'Date cannot be in the future: 2026-03-16; Invalid original_amount: three. Cannot recognize the number format',
    );
  });
});

describe('ExpenseService.import duplicates', () => {
  const row = (date: string, amount: string, description = '') => [date, amount, 'USD', 'Food', description];
  const HEAD = [...HEADER, 'description'];

  it('skips rows already stored', () => {
    const services = newExpenseServices();
    services.expenses.import([HEAD, row('2024-12-24', '10'), row('2024-12-25', '20')]);
    const result = services.expenses.import([
      HEAD,
      row('2024-12-24', '10'),
      row('2024-12-25', '20'),
      row('2024-12-26', '30'),
    ]);
    expect(result).toMatchObject({ imported: 1, duplicates: 2 });
    expect(services.expenses.list({}).items.map((e) => e.date)).toEqual(['2024-12-26', '2024-12-25', '2024-12-24']);
  });

  it('returns an expense already stored in duplicateRows', () => {
    const services = newExpenseServices();
    services.expenses.import([HEAD, row('2024-12-24', '10')]);
    const result = services.expenses.import([HEAD, row('2024-12-24', '10'), row('2024-12-26', '30')]);
    expect(result.duplicateRows).toEqual([HEAD, row('2024-12-24', '10')]);
  });

  it('with M stored and N identical rows in the file returns the first M copies in duplicateRows', () => {
    const services = newExpenseServices();
    services.expenses.import([HEAD, row('2024-12-25', '20'), row('2024-12-25', '20')]);
    const result = services.expenses.import([
      HEAD,
      row('2024-12-25', '20.0'),
      row('2024-12-25', '20.00'),
      row('2024-12-25', '20.000'),
    ]);
    expect(result).toMatchObject({ imported: 1, duplicates: 2 });
    expect(result.duplicateRows).toEqual([HEAD, row('2024-12-25', '20.0'), row('2024-12-25', '20.00')]);
  });

  it('keeps the file header and raw cells in duplicateRows, without an extra column', () => {
    const services = newExpenseServices();
    services.expenses.import([HEAD, row('2024-12-24', '1234.5', 'Groceries')]);
    const header = ['Date', 'Amount', 'Currency', 'Category', 'Description'];
    const columns = {
      Date: 'date',
      Amount: 'original_amount',
      Currency: 'original_currency',
      Category: 'category_id',
      Description: 'description',
    } as const;
    const raw = ['24.12.2024', '1 234,50', ' USD ', 'food', '  groceries '];
    const result = services.expenses.import([header, raw], { columns });
    expect(result).toMatchObject({ imported: 0, duplicates: 1 });
    expect(result.duplicateRows).toEqual([header, raw]);
  });

  it('lists duplicateRows in file order among imported and failed rows, and duplicates counts them', () => {
    const services = newExpenseServices();
    services.expenses.import([HEAD, row('2024-12-24', '10'), row('2024-12-25', '20')]);
    const result = services.expenses.import([
      HEAD,
      row('2024-12-25', '20'),
      row('2024-12-26', 'abc'),
      row('2024-12-27', '30'),
      row('2024-12-24', '10'),
    ]);
    expect(result).toMatchObject({ imported: 1, failed: 1, duplicates: 2 });
    expect(result.duplicateRows).toEqual([HEAD, row('2024-12-25', '20'), row('2024-12-24', '10')]);
  });

  it('adds the extra copies when the file has more identical rows than the DB', () => {
    const services = newExpenseServices();
    services.expenses.import([HEAD, row('2024-12-24', '10'), row('2024-12-25', '20')]);
    const result = services.expenses.import([
      HEAD,
      row('2024-12-24', '10'),
      row('2024-12-25', '20'),
      row('2024-12-25', '20'),
      row('2024-12-26', '30'),
    ]);
    expect(result).toMatchObject({ imported: 2, duplicates: 2 });
    expect(services.expenses.list({}).total).toBe(4);
  });

  it('imports nothing the second time the same file is imported', () => {
    const services = newExpenseServices();
    const file = [HEAD, row('2024-12-24', '10'), row('2024-12-24', '10'), row('2024-12-25', '20')];
    expect(services.expenses.import(file)).toMatchObject({ imported: 3, duplicates: 0 });
    expect(services.expenses.import(file)).toMatchObject({ imported: 0, duplicates: 3 });
  });

  it('imports all identical rows into an empty DB', () => {
    const services = newExpenseServices();
    const ticket = row('2024-12-24', '2.50', 'Bus ticket');
    expect(services.expenses.import([HEAD, ticket, ticket, ticket])).toMatchObject({ imported: 3, duplicates: 0 });
  });

  it('treats 10.5 and 10.50 as the same amount', () => {
    const services = newExpenseServices();
    services.expenses.import([HEAD, row('2024-12-24', '10.50')]);
    expect(services.expenses.import([HEAD, row('2024-12-24', '10.5')])).toMatchObject({ imported: 0, duplicates: 1 });
  });

  it('treats amounts equal to 2 decimals as the same', () => {
    const services = newExpenseServices();
    services.expenses.import([HEAD, row('2024-12-24', '10.001')]);
    expect(services.expenses.import([HEAD, row('2024-12-24', '10')])).toMatchObject({ imported: 0, duplicates: 1 });
  });

  it('treats " groceries " and "groceries" as the same description', () => {
    const services = newExpenseServices();
    services.expenses.import([HEAD, row('2024-12-24', '10', 'groceries')]);
    expect(services.expenses.import([HEAD, row('2024-12-24', '10', ' groceries ')])).toMatchObject({
      imported: 0,
      duplicates: 1,
    });
  });

  it('treats a blank and a missing description as the same', () => {
    const services = newExpenseServices();
    services.expenses.import([HEAD, row('2024-12-24', '10', '')]);
    expect(services.expenses.import([HEADER, ['2024-12-24', '10', 'USD', 'Food']])).toMatchObject({
      imported: 0,
      duplicates: 1,
    });
  });

  it('reports updated as 0', () => {
    const services = newExpenseServices();
    services.expenses.import([HEAD, row('2024-12-24', '10')]);
    expect(services.expenses.import([HEAD, row('2024-12-24', '10'), row('2024-12-25', '5')]).updated).toBe(0);
  });
});
