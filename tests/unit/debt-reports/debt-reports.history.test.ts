import { describe, it, expect } from 'vitest';
import { debtReportSetup, unwrap } from './helpers';

const side = (rest: number, added: number, repaid: number, difference: number) => ({
  rest,
  new: added,
  repaid,
  difference,
});

describe('DebtReportService.history', () => {
  it('gives each year the rest at its end, New, Repaid, and the Difference of the debts closed in it, the current year of its period', () => {
    const { reports, borrow, lend, repaid } = debtReportSetup(() => new Date('2026-03-25T12:00:00'));
    const car = borrow('2024-03-01', 1000, { name: 'Car', to_repay: 1200 });
    repaid(car, '2024-09-01', 400);
    repaid(car, '2025-05-01', 800);
    const phone = borrow('2025-06-01', 500, { name: 'Phone' });
    repaid(phone, '2026-02-01', 100);
    repaid(phone, '2026-03-20', 100);
    const anna = lend('2025-02-01', 300, { name: 'Anna' });
    repaid(anna, '2026-01-15', 300);

    const history = unwrap(
      reports.history({
        currency: 'EUR',
        from: 2024,
        to: 2026,
        current_period: { from: '2026-01-01', to: '2026-03-15' },
      }),
    );
    expect(history).toEqual([
      { year: 2024, partial: false, borrowed: side(800, 1200, 400, 0), lent: side(0, 0, 0, 0) },
      { year: 2025, partial: false, borrowed: side(500, 500, 800, 200), lent: side(300, 300, 0, 0) },
      { year: 2026, partial: true, borrowed: side(400, 0, 100, 0), lent: side(0, 0, 300, 0) },
    ]);
  });
});
