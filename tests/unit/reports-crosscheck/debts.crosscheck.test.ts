import { describe, it, expect } from 'vitest';
import { importOperations } from '../account-balances/statements';
import { capitalSetup, unwrap, YEAR } from '../capital-reports/helpers';

/**
 * One set of debts over 2024 to 2026 with a portfolio and balances: Borrowed in EUR and USD with repayments, one
 * closed by its repayments, one by hand on 2025-11-15 (today), a Lent one with a repayment, and rates of USD on the days that
 * count.
 */
function debtsData() {
  const setup = capitalSetup(() => new Date('2025-11-15T12:00:00'));
  const { services, bank, black, balance, buy, close, rate } = setup;
  rate('2024-01-01', 'USD', 'EUR', 0.95);
  rate('2025-03-01', 'USD', 'EUR', 0.9);
  rate('2025-06-30', 'USD', 'EUR', 0.88);
  rate('2025-11-14', 'USD', 'EUR', 0.85);
  buy(10, 100, { date: '2024-11-10' });
  close('VT', '2024-12-31', 105);
  close('VT', '2025-06-30', 115);
  close('VT', '2025-11-14', 125);
  balance(black.id, '2024-12-31', 3000);
  balance(black.id, '2025-11-14', 3500);
  const credit = unwrap(services.accounts.create({ institution_id: bank.id, name: 'Credit' }));
  const rows: { date: string; amount: number; currency?: string; description: string }[] = [
    { date: '2024-05-01', amount: 2000, description: 'Car' },
    { date: '2024-11-01', amount: -500, description: 'Car 1' },
    { date: '2025-02-01', amount: -700, description: 'Car 2' },
    { date: '2025-03-01', amount: 1000, currency: 'USD', description: 'Dollars' },
    { date: '2025-06-30', amount: -400, currency: 'USD', description: 'Dollars 1' },
    { date: '2025-04-01', amount: -600, description: 'Anna' },
    { date: '2025-09-01', amount: 250, description: 'Anna 1' },
    { date: '2025-05-01', amount: 300, description: 'Phone' },
    { date: '2025-08-01', amount: -330, description: 'Phone 1' },
  ];
  importOperations(
    services,
    credit.id,
    rows.map((row) => ({
      date: row.date,
      amount: row.amount,
      currency: row.currency,
      values: { bank_description: row.description },
    })),
  );
  const ids = new Map(
    services.transactions
      .list({ size: 100 })
      .items.filter((row) => row.account_id === credit.id)
      .map((row) => [row.bank_description as string, row.id]),
  );
  const open = (description: string, values: Record<string, unknown>) => {
    const id = ids.get(description) as number;
    unwrap(services.transactionLinks.create(id, 'debt_records', { kind: 'opening', name: description, ...values }));
    return services.debts.list().items.find((row) => row.opening_transaction_id === id)?.id as number;
  };
  const repay = (description: string, debtId: number) =>
    unwrap(
      services.transactionLinks.create(ids.get(description) as number, 'debt_records', {
        kind: 'repayment',
        debt_id: debtId,
      }),
    );
  const car = open('Car', { direction: 'borrowed', to_repay: 2200 });
  repay('Car 1', car);
  repay('Car 2', car);
  const dollars = open('Dollars', { direction: 'borrowed' });
  repay('Dollars 1', dollars);
  const anna = open('Anna', { direction: 'lent' });
  repay('Anna 1', anna);
  const phone = open('Phone', { direction: 'borrowed', to_repay: 330 });
  repay('Phone 1', phone);
  const ivan = unwrap(
    services.debts.create({ name: 'Ivan', direction: 'borrowed', currency: 'EUR', amount: 400, start: '2025-01-15' }),
  );
  unwrap(services.debts.close(ivan.id));
  unwrap(
    services.debts.create({ name: 'Olha', direction: 'borrowed', currency: 'EUR', amount: 150, start: '2025-02-01' }),
  );
  return setup;
}

const PERIODS = [
  { ...YEAR, to: '2025-11-15' },
  { ...YEAR, to: '2025-06-30' },
  { ...YEAR, from: '2025-04-01', to: '2025-11-15' },
  { ...YEAR, from: '2024-01-01', to: '2025-11-15' },
];
const SIDES = ['borrowed', 'lent'] as const;

describe('Debts in several reports', () => {
  it('the Debts report, the capital, and the capital comparison give the same debts on the same day, and the steps of the attribution add up', () => {
    const { services } = debtsData();
    for (const period of PERIODS) {
      const debts = unwrap(services.debtReports.summary(period));
      const capital = unwrap(services.capitalReports.summary(period));
      const comparison = unwrap(services.comparisonReports.capital({ currency: 'EUR', first: period, second: period }));
      expect(debts.you_owe).toBeGreaterThan(0);
      expect(debts.you_owe).toBeCloseTo(capital.end.debts, 9);
      expect(debts.you_owe).toBeCloseTo(comparison.debts.second, 9);
      const { start, cash_flow, market_gain, final } = capital.attribution;
      expect(start + cash_flow + market_gain).toBeCloseTo(final, 9);
      expect(final).toBeCloseTo(capital.end.net_worth, 9);
    }
  });

  it('the months of the timeline and the years of the history agree with the summary, and the trends with the history', () => {
    const { services } = debtsData();
    const reports = services.debtReports;
    for (const period of PERIODS.filter((p) => p.from.startsWith(p.to.slice(0, 4)))) {
      const summary = unwrap(reports.summary(period));
      const points = unwrap(reports.monthlyTimeline(period)).points.filter((point) => !point.future);
      for (const side of SIDES) {
        const sum = (key: 'new' | 'repaid') => points.reduce((total, point) => total + point[side][key], 0);
        expect(sum('new')).toBeCloseTo(summary.progress[side].new, 9);
        expect(sum('repaid')).toBeCloseTo(summary.progress[side].repaid, 9);
        expect(points[points.length - 1][side].rest).toBeCloseTo(summary.progress[side].left, 9);
      }
    }
    const options = { currency: 'EUR', from: 2024, to: 2025, current_period: { from: '2025-01-01', to: '2025-11-15' } };
    const history = unwrap(reports.history(options));
    for (const point of history) {
      const year = {
        currency: 'EUR',
        from: `${point.year}-01-01`,
        to: point.partial ? '2025-11-15' : `${point.year}-12-31`,
      };
      const summary = unwrap(reports.summary(year));
      for (const side of SIDES) {
        expect(point[side]).toMatchObject({
          rest: summary.progress[side].left,
          new: summary.progress[side].new,
          repaid: summary.progress[side].repaid,
          difference: summary.spotlight.closed[side].difference,
        });
      }
    }
    expect(history[1].borrowed.difference).not.toBe(0);
    const trends = unwrap(reports.trends(options));
    const line = (key: string) => trends.rows.find((row) => row.key === key)?.points.map((point) => point.amount);
    expect(line('you_owe')).toEqual(history.map((point) => point.borrowed.rest));
    expect(line('borrowed')).toEqual(history.map((point) => point.borrowed.new));
    expect(line('owed_to_you')).toEqual(history.map((point) => point.lent.rest));
    expect(line('lent')).toEqual(history.map((point) => point.lent.new));
  });
});
