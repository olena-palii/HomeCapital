import { beforeAll, describe, expect, it } from 'vitest';
import { TODAY, demoOf } from './helpers';

type Demo = ReturnType<typeof demoOf>;

/** Every transaction of the demo, oldest first, by its values. */
function transactionsOf(services: Demo) {
  return services.transactions
    .list({ size: 100000, sortBy: 'date', sortOrder: 'asc' })
    .items.map(({ date, original_amount, original_currency, bank_description, account_id, status }) => ({
      date,
      original_amount,
      original_currency,
      bank_description,
      account_id,
      status,
    }));
}

describe('generateDemo', () => {
  let demo: Demo;
  beforeAll(() => {
    demo = demoOf();
  }, 120_000);

  it('gives transactions from January 1 three years back to yesterday, and the same demo on the same day', () => {
    const transactions = transactionsOf(demo);

    expect(transactions[0].date).toBe('2023-01-01');
    expect(transactions[transactions.length - 1].date).toBe('2026-12-16');
    expect(transactionsOf(demoOf(TODAY))).toEqual(transactions);
  }, 120_000);

  it('imports statements: the transactions have records and approvals, a few stay Pending, and the rules propose for them', () => {
    const transactions = demo.transactions.list({ size: 100000, currency: 'CZK' }).items;
    const pending = transactions.filter((t) => t.status === 'pending');
    const approved = transactions.filter((t) => t.status === 'approved');

    expect(demo.statementImports.list({ size: 1 }).total).toBeGreaterThanOrEqual(8);
    expect(approved.every((t) => t.records > 0)).toBe(true);
    expect(new Set(approved.map((t) => demo.approvals.of(t.id)?.source))).toEqual(new Set(['auto', 'manual']));
    expect(pending.length).toBeGreaterThanOrEqual(5);
    expect(pending.length).toBeLessThan(30);
    expect(pending.filter((t) => t.proposal?.level !== 'unmatched').length).toBeGreaterThanOrEqual(3);
    expect(pending.every((t) => t.date > '2026-11-01')).toBe(true);
  });

  it('has what the reports show: UAH, then CZK, EUR in Cash, a lower third year, trades with dividends and taxes, both debts, transfers, a refund, and commissions', () => {
    const expenses = demo.expenses.list({ size: 100000, currency: 'CZK' }).items;
    const incomes = demo.incomes.list({ size: 100000, currency: 'CZK' }).items;
    const ofYear = (rows: { date: string; amount?: number | null }[], year: string) =>
      rows.filter((row) => row.date.startsWith(year)).reduce((sum, row) => sum + (row.amount ?? 0), 0);
    const currenciesOf = (year: string) =>
      new Set(expenses.filter((e) => e.date.startsWith(year)).map((e) => e.original_currency));

    expect(currenciesOf('2023')).toEqual(new Set(['UAH']));
    expect(currenciesOf('2025')).toEqual(new Set(['CZK']));
    expect(expenses.some((e) => e.original_currency === 'EUR' && e.institution_kind === 'cash')).toBe(true);
    expect(ofYear(incomes, '2025')).toBeLessThan(ofYear(incomes, '2024'));
    expect(ofYear(incomes, '2025')).toBeLessThan(ofYear(incomes, '2026'));
    expect(ofYear(expenses, '2025')).toBeLessThan(ofYear(expenses, '2024'));
    expect(demo.investments.list({ size: 1 }).total).toBeGreaterThan(10);
    expect(demo.dividends.list({ size: 1 }).total).toBeGreaterThan(4);
    expect(demo.taxes.list({ size: 1 }).total).toBeGreaterThan(4);
    expect(
      demo.debts
        .list({})
        .items.map((d) => d.direction)
        .sort(),
    ).toEqual(['borrowed', 'lent']);
    expect(demo.transfers.list({ size: 1 }).total).toBeGreaterThan(40);
    expect(demo.expenses.list({ size: 1, refund: true }).total).toBeGreaterThan(0);
    expect(demo.commissions.list({ size: 1 }).total).toBeGreaterThan(40);
  });

  it('has stored rates and stock prices for every day of its period, so no record is unconverted', () => {
    const weekdays = (from: string) => {
      let count = 0;
      for (
        let day = new Date(`${from}T12:00:00Z`);
        day <= new Date('2026-12-16T12:00:00Z');
        day.setUTCDate(day.getUTCDate() + 1)
      )
        if (day.getUTCDay() !== 0 && day.getUTCDay() !== 6) count++;
      return count;
    };
    const investments = demo.investments.list({ size: 100000, sortBy: 'date', sortOrder: 'asc' }).items;

    expect(
      demo.rates
        .syncStatus()
        .currencies.filter((c) => 'noRates' in c)
        .map((c) => c.status),
    ).toEqual(['synced', 'synced', 'synced', 'synced']);
    for (const stock of ['VT', 'BND']) {
      const firstBuy = investments.find((i) => i.stock === stock)!.date;
      const prices = demo.stockPrices
        .list({ size: 100000 })
        .items.filter((p) => p.stock === stock && p.date >= firstBuy);
      expect(prices).toHaveLength(weekdays(firstBuy));
    }
    for (const currency of ['CZK', 'EUR', 'UAH', 'USD'])
      expect(demo.expenses.list({ size: 100000, currency }).items.every((e) => e.rate_match === 'exact')).toBe(true);
  });

  it('gives each income category it adds a color of its own, as a new category gets in the app', () => {
    const colors = demo.incomeCategories.choices().map((row) => row.color);

    expect(colors.length).toBeGreaterThan(2);
    expect(new Set(colors).size).toBe(colors.length);
  });

  it('has the balances its banks and its broker wrote, equal to what the accounts held, and closed the accounts left in Ukraine', () => {
    const rows = demo.balanceChecks.list({ size: 100 }).items;
    const banked = rows.filter((row) => row.institution_kind !== 'cash');
    const ukraine = rows.filter((row) => row.institution_name === 'Demo Bank UA');

    expect(banked.map((row) => [row.account_name, row.difference])).toEqual(banked.map((row) => [row.account_name, 0]));
    expect(banked.every((row) => row.written_on !== null)).toBe(true);
    expect(ukraine.map((row) => [row.account_status, row.balance])).toEqual([
      ['closed', 0],
      ['closed', 0],
    ]);
    expect(rows.filter((row) => row.institution_kind !== 'cash').map((row) => row.coverage)).toEqual(
      Array(5).fill('covered'),
    );
  });
});
