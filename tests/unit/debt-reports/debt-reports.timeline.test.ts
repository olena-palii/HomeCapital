import { describe, it, expect } from 'vitest';
import { debtReportSetup, unwrap } from './helpers';

const side = (rest: number, added: number, repaid: number) => ({ rest, new: added, repaid });
const EMPTY = side(0, 0, 0);

describe('DebtReportService.monthlyTimeline', () => {
  it('gives each month the rest at its end, New, and Repaid per direction, future months empty', () => {
    const { reports, borrow, lend, repaid } = debtReportSetup();
    const bank = borrow('2025-11-01', 1000, { name: 'Bank' });
    repaid(bank, '2026-01-10', 200);
    borrow('2026-02-05', 400, { name: 'Phone', to_repay: 500 });
    repaid(bank, '2026-03-01', 100);
    const anna = lend('2026-01-20', 300);
    repaid(anna, '2026-02-10', 100);

    const timeline = unwrap(reports.monthlyTimeline({ currency: 'EUR', from: '2026-01-01', to: '2026-03-15' }));
    expect(timeline.period).toEqual({ from: '2026-01-01', to: '2026-03-15' });
    expect(timeline.points.slice(0, 3)).toEqual([
      { month: 1, borrowed: side(800, 0, 200), lent: side(300, 300, 0), partial: false, future: false },
      { month: 2, borrowed: side(1300, 500, 0), lent: side(200, 0, 100), partial: false, future: false },
      { month: 3, borrowed: side(1200, 0, 100), lent: side(200, 0, 0), partial: true, future: false },
    ]);
    expect(timeline.points).toHaveLength(12);
    for (const point of timeline.points.slice(3))
      expect(point).toEqual({ month: point.month, borrowed: EMPTY, lent: EMPTY, partial: false, future: true });
  });
});
