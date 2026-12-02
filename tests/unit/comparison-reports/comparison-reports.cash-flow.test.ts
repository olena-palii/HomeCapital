import { describe, it, expect } from 'vitest';
import { comparisonSetup, unwrap, YEARS } from './helpers';

/** 2024 and 2025, each with an income, a tax, a commission, an expense, and a buy. */
function twoYears() {
  const setup = comparisonSetup();
  const { income, tax, commission, expense, buy } = setup;
  const year = (date: string, scale: number) => {
    income(1000 * scale, { date });
    tax(100 * scale, { date });
    commission(20 * scale, { date });
    expense(500 * scale, { date });
    buy(1, 200 * scale, { date });
  };
  year('2024-06-10', 1);
  year('2025-06-10', 1.5);
  return setup;
}

describe('ComparisonReportService.cashFlow', () => {
  it('has the rows gross income, taxes, fees, expenses, net invested, net savings, and liquid cash, each with the totals of the two periods and their change', () => {
    const { comparisons } = twoYears();
    const { rows } = unwrap(comparisons.cashFlow(YEARS));
    expect(rows.map(({ key, first, second, change }) => ({ key, first, second, amount: change.amount }))).toEqual([
      { key: 'gross_income', first: 1000, second: 1500, amount: 500 },
      { key: 'taxes', first: 100, second: 150, amount: 50 },
      { key: 'fees', first: 20, second: 30, amount: 10 },
      { key: 'expenses', first: 500, second: 750, amount: 250 },
      { key: 'net_invested', first: 200, second: 300, amount: 100 },
      { key: 'net_savings', first: 380, second: 570, amount: 190 },
      { key: 'liquid_cash', first: 180, second: 270, amount: 90 },
    ]);
    for (const row of rows) expect(row.change.percent).toBeCloseTo(50, 6);
  });

  it('a change from a value that is not above zero has no percent', () => {
    const { comparisons, income, expense } = comparisonSetup();
    expense(100, { date: '2024-06-10' });
    expense(150);
    income(1000);
    const rows = new Map(unwrap(comparisons.cashFlow(YEARS)).rows.map((row) => [row.key, row]));
    expect(rows.get('gross_income')?.change).toEqual({ amount: 1000, percent: null });
    expect(rows.get('net_savings')?.change).toEqual({ amount: 950, percent: null });
    expect(rows.get('expenses')?.change).toEqual({ amount: 50, percent: 50 });
  });

  it('the average per month of a side is of its whole months, with its change; a side without a whole month averages over itself and the months it touches; each side gives its range and its whole months', () => {
    const { comparisons, income } = comparisonSetup();
    income(300, { date: '2024-01-20' });
    income(400, { date: '2024-02-10' });
    income(600, { date: '2024-03-10' });
    income(1000);
    const result = unwrap(
      comparisons.cashFlow({
        currency: 'EUR',
        first: { from: '2024-01-15', to: '2024-04-10' },
        second: { from: '2025-06-05', to: '2025-06-20' },
      }),
    );
    expect(result.first).toEqual({
      from: '2024-01-15',
      to: '2024-04-10',
      monthly: { from: '2024-02-01', to: '2024-03-31', months: 2 },
    });
    expect(result.second).toEqual({
      from: '2025-06-05',
      to: '2025-06-20',
      monthly: { from: '2025-06-05', to: '2025-06-20', months: 1 },
    });
    expect(result.rows[0]).toEqual({
      key: 'gross_income',
      first: 1300,
      second: 1000,
      change: { amount: -300, percent: (-300 / 1300) * 100 },
      first_monthly: 500,
      second_monthly: 1000,
      monthly_change: { amount: 500, percent: 100 },
    });
  });

  it('the shares of the expenses, the taxes, the fees, the net invested, and the liquid cash of each side add up to 100, with their shift in percentage points', () => {
    const { comparisons, income, tax, commission, expense, buy } = comparisonSetup();
    income(1000, { date: '2024-06-10' });
    tax(100, { date: '2024-06-10' });
    commission(20, { date: '2024-06-10' });
    expense(500, { date: '2024-06-10' });
    buy(1, 200, { date: '2024-06-10' });
    income(2000);
    tax(200);
    commission(100);
    expense(800);
    buy(1, 500);
    const { shares } = unwrap(comparisons.cashFlow(YEARS));
    expect(shares.map((row) => row.key)).toEqual(['expenses', 'taxes', 'fees', 'net_invested', 'liquid_cash']);
    const expected = [
      [50, 40, -10],
      [10, 10, 0],
      [2, 5, 3],
      [20, 25, 5],
      [18, 20, 2],
    ];
    shares.forEach((row, index) => {
      const [first, second, shift] = expected[index];
      expect(row.first_share).toBeCloseTo(first, 6);
      expect(row.second_share).toBeCloseTo(second, 6);
      expect(row.share_shift).toBeCloseTo(shift, 6);
    });
    for (const side of ['first_share', 'second_share'] as const)
      expect(shares.reduce((sum, row) => sum + (row[side] ?? 0), 0)).toBeCloseTo(100, 6);
  });

  it('a part that is not above zero has no share and no shift, and the other parts share what is above zero', () => {
    const { comparisons, income, tax, commission, expense, buy, sell } = comparisonSetup();
    buy(3, 100, { date: '2023-06-10' });
    income(1000, { date: '2024-06-10' });
    expense(500, { date: '2024-06-10' });
    sell(1, 300, { date: '2024-06-10' });
    income(1000);
    tax(100);
    commission(50);
    expense(400);
    buy(1, 200);
    const shares = new Map(unwrap(comparisons.cashFlow(YEARS)).shares.map((row) => [row.key, row]));
    for (const key of ['taxes', 'fees', 'net_invested'] as const) {
      expect(shares.get(key)?.first_share).toBeNull();
      expect(shares.get(key)?.share_shift).toBeNull();
    }
    expect(shares.get('taxes')?.second_share).toBeCloseTo(10, 6);
    expect(shares.get('expenses')?.first_share).toBeCloseTo((500 / 1300) * 100, 6);
    expect(shares.get('liquid_cash')?.first_share).toBeCloseTo((800 / 1300) * 100, 6);
    expect(shares.get('liquid_cash')?.share_shift).toBeCloseTo(25 - (800 / 1300) * 100, 6);
  });

  it('what has no rate counts as 0 and is named for its side', () => {
    const { comparisons, income, expense } = comparisonSetup();
    income(1000, { date: '2024-06-10' });
    income(500, { date: '2024-06-10', original_currency: 'USD' });
    expense(200);
    expense(80, { original_currency: 'GBP' });
    expense(90, { original_currency: 'CHF' });
    const result = unwrap(comparisons.cashFlow(YEARS));
    expect(result.rows[0]).toMatchObject({ key: 'gross_income', first: 1000, second: 0 });
    expect(result.rows[3]).toMatchObject({ key: 'expenses', first: 0, second: 200 });
    expect(result.unconverted).toEqual({
      first: { count: 1, currencies: ['USD'] },
      second: { count: 2, currencies: ['CHF', 'GBP'] },
    });
  });
});
