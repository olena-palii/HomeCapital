import { describe, it, expect } from 'vitest';
import { investmentSetup, unwrap } from './helpers';

describe('InvestmentReportService.history', () => {
  it('has one point per year of the range, oldest first, with the cost and the value of its last day and the change of the value against the year before; a year before the first investment is a point of zeros', () => {
    const { reports, buy, close, stock } = investmentSetup();
    buy(10, 100, { date: '2023-05-10' });
    buy(10, 100, { date: '2024-05-10' });
    stock('VT', { currency: 'EUR' });
    close('VT', '2023-12-29', 120);
    close('VT', '2024-12-31', 150);
    const points = unwrap(reports.history({ currency: 'EUR', from: 2022, to: 2024 }));
    expect(
      points.map((point) => [point.year, point.cost_basis, point.market_value, point.value_change_percent]),
    ).toEqual([
      [2022, 0, 0, null],
      [2023, 1000, 1200, null],
      [2024, 2000, 3000, 150],
    ]);
    expect(points[2]).toMatchObject({ unrealized: { gain: 1000 }, return_percent: 50, partial: false });
    expect(unwrap(reports.history({ currency: 'EUR', from: 2024, to: 2024 }))[0].value_change_percent).toBe(150);
  });

  it('every year has its buys, sells, dividends, taxes, and commissions', () => {
    const { reports, buy, sell, dividend, tax, commission } = investmentSetup();
    const trade = buy(10, 100, { date: '2023-05-10' });
    sell(5, 120, { date: '2024-05-10' });
    const paid = dividend(40, { date: '2024-06-10' });
    tax(4, { date: '2024-06-10', dividend_id: paid.id });
    commission(2, { date: '2023-05-10', investment_id: trade.id });
    commission(1, { date: '2024-01-10' });
    const flows = unwrap(reports.history({ currency: 'EUR', from: 2023, to: 2024 })).map((point) => ({
      year: point.year,
      buys: point.buys,
      sells: point.sells,
      dividends: point.dividends,
      taxes: point.taxes,
      commissions: point.commissions,
    }));
    expect(flows).toEqual([
      { year: 2023, buys: 1000, sells: 0, dividends: 0, taxes: 0, commissions: 2 },
      { year: 2024, buys: 0, sells: 600, dividends: 40, taxes: 4, commissions: 1 },
    ]);
  });

  it('the current year is partial and is valued on the last day of the current period, with the flows up to that day', () => {
    const { reports, buy, close, stock } = investmentSetup();
    buy(10, 100, { date: '2025-05-10' });
    buy(10, 100, { date: '2026-03-14' });
    stock('VT', { currency: 'EUR' });
    close('VT', '2025-12-31', 100);
    close('VT', '2026-03-10', 120);
    const points = unwrap(
      reports.history({
        currency: 'EUR',
        from: 2025,
        to: 2026,
        current_period: { from: '2026-01-01', to: '2026-03-12' },
      }),
    );
    expect(points.map((point) => [point.year, point.partial, point.cost_basis, point.market_value])).toEqual([
      [2025, false, 1000, 1000],
      [2026, true, 1000, 1200],
    ]);
    expect(points[1].buys).toBe(0);
  });
});
