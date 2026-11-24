import { describe, it, expect } from 'vitest';
import { newReportServices, categoryId, spend, rate, unwrap } from './helpers';

describe('ExpenseReportService.topExpenses', () => {
  it('returns top 5 converted expenses by default sorted by amount desc, date desc, id desc', () => {
    const services = newReportServices();
    const food = unwrap(services.categories.create({ name: 'Food', color: '#16a34a' })).id;
    const rent = unwrap(services.categories.create({ name: 'Rent', color: '#dc2626' })).id;
    rate(services, '2026-03-01', 'EUR', 'UAH', 50);

    const a = spend(services, food, '2026-03-01', 100, { description: 'Older 100' });
    const b = spend(services, food, '2026-03-02', 100, { description: 'Newer 100 first' });
    const c = spend(services, food, '2026-03-02', 100, { description: 'Newer 100 second' });
    const d = spend(services, rent, '2026-03-01', 10, {
      original_currency: 'EUR',
      mandatory: true,
      regular: true,
      description: 'Rent EUR',
    });
    spend(services, food, '2026-03-01', 50);
    spend(services, food, '2026-03-01', 25);
    // Unconverted expense should be ignored even with large original_amount.
    spend(services, food, '2026-03-01', 99999, { original_currency: 'CZK' });

    const rows = unwrap(services.reports.topExpenses({ currency: 'UAH', from: '2026-01-01', to: '2026-12-31' }));
    expect(rows).toEqual([
      {
        id: d.id,
        date: '2026-03-01',
        description: 'Rent EUR',
        category_id: rent,
        category: 'Rent',
        color: '#dc2626',
        original_amount: 10,
        original_currency: 'EUR',
        amount: 500,
        mandatory: true,
        regular: true,
        subscription: false,
      },
      expect.objectContaining({ id: c.id, amount: 100 }),
      expect.objectContaining({ id: b.id, amount: 100 }),
      expect.objectContaining({ id: a.id, amount: 100 }),
      expect.objectContaining({ amount: 50 }),
    ]);
  });

  it('filters by optional category_id and clamps limit to 1..50', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    const rent = categoryId(services, 'Rent');
    spend(services, rent, '2026-03-01', 1000);
    for (let i = 1; i <= 55; i++) spend(services, food, '2026-03-02', i);

    const filtered = unwrap(
      services.reports.topExpenses({
        currency: 'UAH',
        from: '2026-01-01',
        to: '2026-12-31',
        category_id: food,
        limit: 2,
      }),
    );
    expect(filtered.map((r) => r.amount)).toEqual([55, 54]);

    const minClamped = unwrap(
      services.reports.topExpenses({
        currency: 'UAH',
        from: '2026-01-01',
        to: '2026-12-31',
        category_id: food,
        limit: 0,
      }),
    );
    expect(minClamped).toHaveLength(1);

    const maxClamped = unwrap(
      services.reports.topExpenses({
        currency: 'UAH',
        from: '2026-01-01',
        to: '2026-12-31',
        category_id: food,
        limit: 100,
      }),
    );
    expect(maxClamped).toHaveLength(50);
  });

  it('filters by optional subscription flag', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    spend(services, food, '2026-03-01', 500, { description: 'One-off', subscription: false });
    const sub = spend(services, food, '2026-03-02', 120, { description: 'Monthly Pass', subscription: true });

    const rows = unwrap(
      services.reports.topExpenses({
        currency: 'UAH',
        from: '2026-01-01',
        to: '2026-12-31',
        subscription: true,
      }),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: sub.id, description: 'Monthly Pass', subscription: true });
  });
});
