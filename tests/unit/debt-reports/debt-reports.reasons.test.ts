import { describe, it, expect } from 'vitest';
import { debtReportSetup, unwrap } from './helpers';

describe('DebtReportService reasons', () => {
  it('a month of the timeline counts its flows only inside the period, so the months add up to the period', () => {
    const { reports, borrow, repaid } = debtReportSetup();
    const bank = borrow('2026-01-05', 1000, { name: 'Bank' });
    repaid(bank, '2026-01-10', 200);
    repaid(bank, '2026-01-20', 100);
    repaid(bank, '2026-02-25', 50);
    const period = { currency: 'EUR', from: '2026-01-15', to: '2026-02-20' };

    const timeline = unwrap(reports.monthlyTimeline(period));
    const summary = unwrap(reports.summary(period));

    expect(timeline.points.slice(0, 2).map((point) => point.borrowed)).toEqual([
      { rest: 700, new: 0, repaid: 100 },
      { rest: 700, new: 0, repaid: 0 },
    ]);
    const monthsRepaid = timeline.points.reduce((sum, point) => sum + point.borrowed.repaid, 0);
    expect(monthsRepaid).toBe(summary.progress.borrowed.repaid);
  });
});
