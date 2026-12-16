import { describe, it, expect } from 'vitest';
import { addDebt, debtsSetup, unwrap } from './helpers';

describe('DebtService.create', () => {
  it('needs a Name, a Direction, a Currency, and a Start, each refused on its field', () => {
    const { services } = debtsSetup();
    const result = services.debts.create({ amount: 100 });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.map((issue) => issue.field).sort()).toEqual(['currency', 'direction', 'name', 'start']);
  });

  it('refuses an Amount or a To repay of zero, and a Deadline before Start, each on its field', () => {
    const { services } = debtsSetup();
    const base = { name: 'Anna', direction: 'lent', currency: 'EUR', start: '2026-03-01' };
    const fieldsOf = (input: Record<string, unknown>) => {
      const result = services.debts.create({ ...base, ...input });
      return result.ok ? [] : result.issues;
    };
    expect(fieldsOf({ amount: 0 })).toEqual([{ field: 'amount', message: 'Amount must be greater than 0' }]);
    expect(fieldsOf({ amount: 100, to_repay: 0 })).toEqual([
      { field: 'to_repay', message: 'To repay must be greater than 0' },
    ]);
    expect(fieldsOf({ amount: 100, deadline: '2026-02-28' })).toEqual([
      { field: 'deadline', message: 'Deadline must not be before Start' },
    ]);
    expect(fieldsOf({ name: 'x'.repeat(51), amount: 100 }).map((issue) => issue.field)).toEqual(['name']);
    expect(services.debts.list().total).toBe(0);
  });
});

describe('DebtService.batchDelete', () => {
  it('deletes the debts with their records, and puts their transactions back on Pending', () => {
    const { services, tx, open, repay, statusOf } = debtsSetup();
    const opening = tx({ date: '2026-03-01', amount: -100, description: 'Anna' });
    const debt = open(opening, { direction: 'lent' });
    const back = tx({ date: '2026-03-05', amount: 40 });
    unwrap(repay(back, debt.id));
    const kept = addDebt(services, { name: 'Ivan' });
    const byHand = addDebt(services, { name: 'Oleh' });
    expect(services.debts.batchDelete([debt.id, byHand.id])).toEqual({
      ok: true,
      data: { deleted: 2, failed: 0, errors: [] },
    });
    expect(services.debts.list().items.map((row) => row.id)).toEqual([kept.id]);
    expect([statusOf(opening), statusOf(back)]).toEqual(['pending', 'pending']);
    expect(unwrap(services.transactionLinks.records(back)).records).toEqual([]);
  });
});
