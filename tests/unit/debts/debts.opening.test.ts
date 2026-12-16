import { describe, it, expect } from 'vitest';
import { debtsSetup } from './helpers';

describe('New record → Debt', () => {
  it('opens a debt of the transaction, named by its description, and approves the transaction', () => {
    const { services, tx, open, statusOf } = debtsSetup();
    const paid = tx({ date: '2026-03-12', amount: 60, description: 'Anna, ресторан' });
    const debt = open(paid, { direction: 'borrowed' });
    expect(debt).toMatchObject({
      name: 'Anna, ресторан',
      direction: 'borrowed',
      currency: 'EUR',
      amount: 60,
      to_repay: 60,
      repaid: 0,
      start: '2026-03-12',
      deadline: null,
      status: 'open',
      opening_transaction_id: paid,
    });
    expect(statusOf(paid)).toBe('approved');
    expect(services.transactionLinks.records(paid)).toMatchObject({
      ok: true,
      data: { remainder: 0, records: [{ table: 'debt_records', adds: 60 }] },
    });
  });

  it('names a debt of a transaction without a description by its direction and date, in the currency of it', () => {
    const { tx, open } = debtsSetup();
    const lent = tx({ date: '2026-03-12', amount: -500, currency: 'USD' });
    const debt = open(lent, { direction: 'lent', to_repay: 550, deadline: '2026-06-01' });
    expect(debt).toMatchObject({
      name: 'Lent 2026-03-12',
      direction: 'lent',
      currency: 'USD',
      amount: 500,
      to_repay: 550,
      start: '2026-03-12',
      deadline: '2026-06-01',
    });
  });

  it('refuses an opening of the other sign of its direction, and leaves the transaction pending', () => {
    const { services, tx, statusOf } = debtsSetup();
    const out = tx({ date: '2026-03-12', amount: -60 });
    const into = tx({ date: '2026-03-12', amount: 60 });
    const open = (id: number, direction: string) =>
      services.transactionLinks.create(id, 'debt_records', { kind: 'opening', direction });
    expect(open(out, 'borrowed')).toEqual({
      ok: false,
      issues: [{ field: 'direction', message: 'A borrowed debt opens with money in' }],
    });
    expect(open(into, 'lent')).toEqual({
      ok: false,
      issues: [{ field: 'direction', message: 'A lent debt opens with money out' }],
    });
    expect([statusOf(out), statusOf(into)]).toEqual(['pending', 'pending']);
    expect(services.debts.list().total).toBe(0);
  });

  it('locks Amount, Currency, and Start of a debt with an opening; its name, To repay, and Deadline change', () => {
    const { services, tx, open } = debtsSetup();
    const debt = open(tx({ date: '2026-03-12', amount: -500, description: 'Anna' }), { direction: 'lent' });
    const issues = (patch: Record<string, unknown>) => {
      const result = services.debts.update(debt.id, patch);
      return result.ok ? [] : result.issues;
    };
    expect(issues({ amount: 400 })).toEqual([{ field: 'amount', message: 'Follows the opening transaction' }]);
    expect(issues({ currency: 'USD' })).toEqual([{ field: 'currency', message: 'Follows the opening transaction' }]);
    expect(issues({ start: '2026-03-01' })).toEqual([{ field: 'start', message: 'Follows the opening transaction' }]);
    expect(issues({ amount: 500, name: 'Anna 2026-03', to_repay: 520, deadline: '2026-05-01' })).toEqual([]);
    expect(services.debts.get(debt.id)).toMatchObject({
      name: 'Anna 2026-03',
      amount: 500,
      to_repay: 520,
      deadline: '2026-05-01',
    });
  });
});
