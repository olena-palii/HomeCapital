import { describe, it, expect } from 'vitest';
import { capitalSetup, unwrap, YEAR } from './helpers';

describe('CapitalReportService.monthlyTimeline', () => {
  it('always has 12 months, each with the investments, the banks, and the cash of its last day before taxes, and its change against the month before', () => {
    const { reports, black, wallet, balance, buy, close, taxRates, income } = capitalSetup();
    balance(black.id, '2024-12-31', 1000);
    balance(black.id, '2025-01-31', 1100);
    balance(black.id, '2025-03-31', 1300);
    balance(wallet.id, '2025-06-30', 50);
    buy(10, 100, { date: '2025-02-10' });
    close('VT', '2025-02-28', 100);
    close('VT', '2025-06-30', 110);
    taxRates({ 2025: 20 });
    income(1000);
    const report = unwrap(reports.monthlyTimeline(YEAR));
    expect(report.period).toEqual({ from: '2025-01-01', to: '2025-12-31' });
    expect(report.points).toHaveLength(12);
    expect(report.points.slice(0, 3)).toEqual([
      { month: 1, investments: 0, banks: 1100, cash: 0, total: 1100, change: null, partial: false, future: false },
      { month: 2, investments: 1000, banks: 1100, cash: 0, total: 2100, change: 1000, partial: false, future: false },
      { month: 3, investments: 1000, banks: 1300, cash: 0, total: 2300, change: 200, partial: false, future: false },
    ]);
    expect(report.points[5]).toMatchObject({ month: 6, investments: 1100, cash: 50, total: 2450, change: 150 });
    expect(report.points[11]).toMatchObject({ month: 12, total: 2450, change: 0 });
  });

  it('a month the period cuts is partial and of the last day of the period, a month after it is still to come; the taxes due are given next to the months', () => {
    const { reports, black, balance, taxRates, income } = capitalSetup();
    balance(black.id, '2025-02-28', 1000);
    balance(black.id, '2025-03-10', 1200);
    balance(black.id, '2025-03-20', 9999);
    taxRates({ 2025: 20 });
    income(1000, { date: '2025-02-10' });
    const report = unwrap(reports.monthlyTimeline({ ...YEAR, to: '2025-03-15' }));
    expect(report.taxes_due).toBe(200);
    expect(report.points[2]).toEqual({
      month: 3,
      investments: 0,
      banks: 1200,
      cash: 0,
      total: 1200,
      change: 200,
      partial: true,
      future: false,
    });
    expect(report.points[3]).toEqual({
      month: 4,
      investments: 0,
      banks: 0,
      cash: 0,
      total: 0,
      change: null,
      partial: false,
      future: true,
    });
    expect(report.points.filter((point) => point.future)).toHaveLength(9);
  });
});
