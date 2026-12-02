import { describe, it, expect } from 'vitest';
import { investmentSetup } from './helpers';

const PERIOD = { from: '2025-01-01', to: '2025-12-31' };

describe('InvestmentReportService.totals and totalsBy', () => {
  it('totals names the trades without a rate apart from the fees of investing', () => {
    const { reports, buy, sell, commission, tax } = investmentSetup();
    const bought = buy(10, 10, { original_currency: 'USD' });
    sell(2, 12, { original_currency: 'GBP' });
    buy(5, 10);
    commission(3, { investment_id: bought.id, original_currency: 'CHF' });
    tax(1, { investment_id: bought.id, original_currency: 'PLN' });
    const totals = reports.totals(PERIOD, 'EUR');
    expect(totals.unconverted_trades).toEqual({ count: 2, currencies: ['GBP', 'USD'] });
    expect(totals.unconverted).toEqual({ count: 4, currencies: ['CHF', 'GBP', 'PLN', 'USD'] });
  });

  it('totalsBy splits a period by month and by year and adds up to totals', () => {
    const { reports, buy, sell, commission, tax, dividend } = investmentSetup();
    buy(1, 999, { date: '2024-11-30' });
    buy(10, 10, { date: '2024-12-10' });
    const bought = buy(20, 10, { date: '2025-01-10' });
    commission(3, { date: '2025-01-10', investment_id: bought.id });
    sell(5, 12, { date: '2025-02-10' });
    buy(1, 10, { date: '2025-02-11', original_currency: 'USD' });
    const paid = dividend(40, { date: '2025-03-10' });
    tax(6, { date: '2025-03-10', dividend_id: paid.id });
    commission(2, { date: '2025-03-20', original_currency: 'CHF' });
    buy(1, 999, { date: '2025-04-01' });
    const period = { from: '2024-12-01', to: '2025-03-31' };
    const months = reports.totalsBy(period, 'EUR', 'month');
    expect([...months.keys()]).toEqual(['2024-12', '2025-01', '2025-02', '2025-03']);
    expect(months.get('2025-01')).toEqual({
      buys: 200,
      sells: 0,
      net_invested: 200,
      commissions: 3,
      taxes: 0,
      unconverted: { count: 0, currencies: [] },
      unconverted_trades: { count: 0, currencies: [] },
    });
    expect(months.get('2025-02')).toMatchObject({
      buys: 0,
      sells: 60,
      net_invested: -60,
      unconverted: { count: 1, currencies: ['USD'] },
      unconverted_trades: { count: 1, currencies: ['USD'] },
    });
    expect(months.get('2025-03')).toMatchObject({
      net_invested: 0,
      taxes: 6,
      unconverted: { count: 1, currencies: ['CHF'] },
      unconverted_trades: { count: 0, currencies: [] },
    });
    const years = reports.totalsBy(period, 'EUR', 'year');
    expect([...years.keys()]).toEqual(['2024', '2025']);
    expect(years.get('2024')).toMatchObject({ buys: 100, net_invested: 100 });
    const totals = reports.totals(period, 'EUR');
    for (const split of [months, years]) {
      const parts = [...split.values()];
      const sum = (pick: (part: (typeof parts)[number]) => number) =>
        parts.reduce((total, part) => total + pick(part), 0);
      for (const key of ['buys', 'sells', 'net_invested', 'commissions', 'taxes'] as const)
        expect(sum((part) => part[key])).toBeCloseTo(totals[key]);
      expect(sum((part) => part.unconverted.count)).toBe(totals.unconverted.count);
      expect(sum((part) => part.unconverted_trades.count)).toBe(totals.unconverted_trades.count);
    }
  });
});
