import { describe, it, expect } from 'vitest';
import { newReportServices, categoryId, spend, unwrap } from './helpers';

describe('ExpenseReportService reasons', () => {
  it('a comparison counts shares among the categories above zero: a category of refunds takes nothing from the others', () => {
    const services = newReportServices();
    const [food, transport, clothing] = ['Food', 'Transport', 'Clothing'].map((name) => categoryId(services, name));
    spend(services, food, '2024-01-10', 300);
    spend(services, transport, '2024-01-11', 100);
    spend(services, clothing, '2024-01-12', -100);
    spend(services, food, '2025-01-10', 100);
    spend(services, transport, '2025-01-11', 100);

    const report = unwrap(
      services.reports.comparison({
        currency: 'UAH',
        first: { from: '2024-01-01', to: '2024-12-31' },
        second: { from: '2025-01-01', to: '2025-12-31' },
      }),
    );

    const shares = Object.fromEntries(report.rows.map((row) => [row.category, [row.first_share, row.second_share]]));
    expect(shares).toEqual({ Food: [75, 50], Transport: [25, 50], Clothing: [null, 0] });
    expect(report.totals).toMatchObject({ first: 300, second: 200, first_share: 100, second_share: 100 });
  });
});
