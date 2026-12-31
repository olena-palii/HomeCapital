import { describe, it, expect } from 'vitest';
import { debtReportSetup, unwrap } from './helpers';

const OPTIONS = { currency: 'EUR', from: 2024, to: 2026, current_period: { from: '2026-01-01', to: '2026-03-15' } };

describe('DebtReportService.trends', () => {
  it('gives You Owe and Borrowed with growth against the year before, and no Lent rows without Lent debts', () => {
    const { reports, borrow, repaid } = debtReportSetup();
    const car = borrow('2024-03-01', 1000, { name: 'Car' });
    repaid(car, '2024-09-01', 200);
    borrow('2025-06-01', 1500, { name: 'Phone' });
    borrow('2026-02-01', 100, { name: 'Shoes' });

    const { rows } = unwrap(reports.trends({ ...OPTIONS, selected_year: 2025 }));
    expect(rows).toEqual([
      {
        key: 'you_owe',
        growth_percent: ((2300 - 800) / 800) * 100,
        points: [
          { year: 2024, amount: 800, partial: false },
          { year: 2025, amount: 2300, partial: false },
          { year: 2026, amount: 2400, partial: true },
        ],
      },
      {
        key: 'borrowed',
        growth_percent: 50,
        points: [
          { year: 2024, amount: 1000, partial: false },
          { year: 2025, amount: 1500, partial: false },
          { year: 2026, amount: 100, partial: true },
        ],
      },
    ]);
  });

  it('gives Owed to You and Lent with Lent debts', () => {
    const { reports, lend } = debtReportSetup();
    lend('2025-02-01', 300);
    const { rows } = unwrap(reports.trends({ ...OPTIONS, selected_year: 2026 }));
    expect(rows.map((row) => row.key)).toEqual(['you_owe', 'borrowed', 'owed_to_you', 'lent']);
    expect(rows[2].points.map((point) => point.amount)).toEqual([0, 300, 300]);
    expect(rows[2].growth_percent).toBe(0);
    expect(rows[3]).toMatchObject({ growth_percent: -100, points: [{ amount: 0 }, { amount: 300 }, { amount: 0 }] });
  });

  it('has no percent for the first year, nor after a year without debt', () => {
    const { reports, borrow } = debtReportSetup();
    borrow('2025-06-01', 1500);
    const growthOf = (selected_year: number) =>
      unwrap(reports.trends({ ...OPTIONS, selected_year })).rows.map((row) => row.growth_percent);
    expect(growthOf(2024)).toEqual([null, null]);
    expect(growthOf(2025)).toEqual([null, null]);
    expect(growthOf(2026)).toEqual([0, -100]);
  });
});
