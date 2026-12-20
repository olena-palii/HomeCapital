import { describe, it, expect } from 'vitest';
import { refundsSetup, unwrap } from './helpers';

describe('RefundService.of', () => {
  it('gives the refunds of an original by date with the percent given back, and the original of a refund', () => {
    const { services, expense } = refundsSetup();
    const bought = expense({ original_amount: 200, description: 'Jacket' });
    const late = expense({ date: '2026-03-14', original_amount: -100, refund_of_id: bought.id });
    const early = expense({ date: '2026-03-12', original_amount: -50, refund_of_id: bought.id, description: 'Part' });

    expect(unwrap(services.refunds.of('expenses', bought.id))).toEqual({
      original: null,
      items: [
        { id: early.id, date: '2026-03-12', original_amount: -50, original_currency: 'EUR', description: 'Part' },
        { id: late.id, date: '2026-03-14', original_amount: -100, original_currency: 'EUR', description: null },
      ],
      percent: 75,
    });
    expect(unwrap(services.refunds.of('expenses', early.id))).toEqual({
      original: {
        id: bought.id,
        date: '2026-03-10',
        original_amount: 200,
        original_currency: 'EUR',
        description: 'Jacket',
        label: 'Food',
      },
      items: [],
      percent: null,
    });
  });

  it('names the original by what its page shows: the category, the stock, the type', () => {
    const { services, add } = refundsSetup();
    const labels = {
      incomes: 'Salary',
      dividends: 'AAPL',
      commissions: 'unknown',
      taxes: 'unknown',
    } as const;
    for (const [table, label] of Object.entries(labels) as [keyof typeof labels, string][]) {
      const original = add[table]();
      const back = add[table]({ original_amount: -1, refund_of_id: original.id });
      expect(unwrap(services.refunds.of(table, back.id)).original?.label, table).toBe(label);
    }
  });

  it('has no percent without refunds, with a refund in another currency, and for an original of nothing; a record of no id is not found', () => {
    const { services, expense } = refundsSetup();
    const [bought, zero] = [expense(), expense({ original_amount: 0 })];
    expect(unwrap(services.refunds.of('expenses', bought.id)).percent).toBeNull();
    const back = expense({ original_amount: -10, refund_of_id: bought.id });
    unwrap(services.expenses.update(back.id, { original_currency: 'USD' }));
    expect(unwrap(services.refunds.of('expenses', bought.id)).percent).toBeNull();
    expense({ original_amount: -1, refund_of_id: zero.id });
    expect(unwrap(services.refunds.of('expenses', zero.id)).percent).toBeNull();
    expect(services.refunds.of('expenses', 999)).toEqual({ ok: false, issues: [{ message: 'Not found id=999' }] });
  });

  it('a listed record carries what its refunds give back: their sum, none when one is in another currency, and nothing without refunds', () => {
    const { services, expense } = refundsSetup();
    const [bought, mixed, plain] = [expense({ original_amount: 200 }), expense(), expense()];
    expense({ original_amount: -50, refund_of_id: bought.id });
    const back = expense({ original_amount: -100.5, refund_of_id: bought.id });
    const other = expense({ original_amount: -10, refund_of_id: mixed.id });
    unwrap(services.expenses.update(other.id, { original_currency: 'USD' }));

    const rows = new Map(services.expenses.list({ currency: 'EUR' }).items.map((row) => [row.id, row]));

    expect(rows.get(bought.id)).toMatchObject({ refunded: 150.5 });
    expect(rows.get(mixed.id)).toMatchObject({ refunded: null });
    expect(rows.get(plain.id)).not.toHaveProperty('refunded');
    expect(rows.get(back.id)).not.toHaveProperty('refunded');
    const listWithoutCurrency = services.expenses.list();
    expect(listWithoutCurrency.items.find((row) => row.id === bought.id)).toMatchObject({ refunded: 150.5 });
  });
});
