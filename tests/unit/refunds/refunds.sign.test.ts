import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { feesSetup, received } from '../fees/helpers';

describe('A refund is a record with a negative amount', () => {
  it('an expense, an income, a dividend, and a commission take one, list it with a negative converted amount, and filter by refund', () => {
    const { services, income, dividend, commission } = feesSetup();
    unwrap(services.rates.create({ date: '2026-03-10', from_currency: 'USD', to_currency: 'EUR', rate: 0.5 }));
    const food = unwrap(services.categories.create({ name: 'Food' }));
    const values = { original_amount: -80, original_currency: 'USD' };
    const expense = (input: Record<string, unknown>) =>
      unwrap(
        services.expenses.create({ date: '2026-03-10', category_id: food.id, original_currency: 'EUR', ...input }),
      );
    const tables = {
      expenses: [services.expenses, expense(values), expense({ original_amount: 0 })],
      incomes: [services.incomes, income(values), income({ original_amount: 0 })],
      dividends: [services.dividends, dividend(values), dividend({ original_amount: 0 })],
      commissions: [services.commissions, commission(values), commission({ original_amount: 0 })],
    } as const;

    for (const [table, [service, back, zero]] of Object.entries(tables)) {
      const ids = (refund?: boolean) =>
        service.list({ refund, currency: 'EUR', sortBy: 'id', sortOrder: 'asc' }).items.map((row) => row.id);
      expect(service.list({ refund: true, currency: 'EUR' }).items, table).toMatchObject([
        { id: back.id, original_amount: -80, amount: -40 },
      ]);
      expect(ids(false), table).toEqual([zero.id]);
      expect(ids(), table).toEqual([back.id, zero.id]);
    }
  });

  it('matches amount_range by its amount without the minus, and with refund only the refunds in range are kept', () => {
    const { services } = feesSetup();
    const food = unwrap(services.categories.create({ name: 'Food' }));
    const expense = (original_amount: number) =>
      unwrap(
        services.expenses.create({
          date: '2026-03-10',
          category_id: food.id,
          original_currency: 'EUR',
          original_amount,
        }),
      );
    const back = expense(-30);
    const paid = expense(30);
    expense(-50);
    const ids = (filter: { refund?: boolean }) =>
      services.expenses
        .list({ ...filter, amount_range: { from: 20, to: 40 }, sortBy: 'id', sortOrder: 'asc' })
        .items.map((row) => row.id);
    expect(ids({})).toEqual([back.id, paid.id]);
    expect(ids({ refund: true })).toEqual([back.id]);
  });

  it('a transfer and an investment reject a negative amount', () => {
    const { services, white, investment } = feesSetup();
    expect(services.transfers.create(received(white.id, { received_amount: -5 }))).toMatchObject({ ok: false });
    const bought = investment();
    expect(services.investments.update(bought.id, { quantity: -1 })).toMatchObject({ ok: false });
    expect(services.investments.update(bought.id, { original_amount: -1 })).toMatchObject({ ok: false });
  });
});
