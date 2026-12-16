import { describe, it, expect } from 'vitest';
import { addDebt, addRate, debtsSetup, unwrap } from './helpers';

describe('Repayments of a debt', () => {
  it('add up to Repaid and Progress, and one transaction may repay several debts', () => {
    const { services, tx, open, repay, statusOf } = debtsSetup();
    const anna = open(tx({ date: '2026-03-01', amount: -100, description: 'Anna' }), { direction: 'lent' });
    const ivan = open(tx({ date: '2026-03-02', amount: -500, description: 'Ivan' }), { direction: 'lent' });
    const back = tx({ date: '2026-03-10', amount: 300 });
    unwrap(repay(back, anna.id, 100));
    expect(statusOf(back)).toBe('pending');
    unwrap(repay(back, ivan.id));
    expect(statusOf(back)).toBe('approved');
    expect(services.debts.get(anna.id)).toMatchObject({ repaid: 100, progress: 100 });
    expect(services.debts.get(ivan.id)).toMatchObject({ repaid: 200, progress: 40, status: 'open' });
  });

  it('gives a Progress above 100% when more came back than To repay', () => {
    const { services, tx, open, repay } = debtsSetup();
    const debt = open(tx({ date: '2026-03-01', amount: 60, description: 'Anna, ресторан' }), { direction: 'borrowed' });
    unwrap(repay(tx({ date: '2026-03-10', amount: -62.4 }), debt.id));
    expect(services.debts.get(debt.id)).toMatchObject({ repaid: 62.4, progress: 104 });
  });

  it('counts a repayment in another currency at the rate of its date, and one without a rate as nothing', () => {
    const { services, tx, open, repay } = debtsSetup();
    const debt = open(tx({ date: '2026-03-01', amount: -500, description: 'Anna' }), { direction: 'lent' });
    addRate(services, '2026-03-10', 'USD', 'EUR', 0.9);
    unwrap(repay(tx({ date: '2026-03-10', amount: 100, currency: 'USD' }), debt.id));
    expect(services.debts.get(debt.id)).toMatchObject({ repaid: 90, progress: 18 });
    unwrap(repay(tx({ date: '2026-03-11', amount: 50, currency: 'GBP' }), debt.id));
    expect(services.debts.get(debt.id)).toMatchObject({ repaid: 90 });
  });

  it('refuses a repayment of the wrong sign, of a closed debt, and of a debt without an opening', () => {
    const { services, tx, open, repay, statusOf } = debtsSetup();
    const lent = open(tx({ date: '2026-03-01', amount: -100, description: 'Anna' }), { direction: 'lent' });
    const borrowed = open(tx({ date: '2026-03-01', amount: 100, description: 'Bank' }), { direction: 'borrowed' });
    expect(repay(tx({ date: '2026-03-05', amount: -10 }), lent.id)).toEqual({
      ok: false,
      issues: [{ field: 'debt_id', message: 'A lent debt is repaid with money in' }],
    });
    expect(repay(tx({ date: '2026-03-05', amount: 10 }), borrowed.id)).toEqual({
      ok: false,
      issues: [{ field: 'debt_id', message: 'A borrowed debt is repaid with money out' }],
    });
    unwrap(repay(tx({ date: '2026-03-06', amount: 100 }), lent.id));
    const late = tx({ date: '2026-03-07', amount: 20 });
    expect(repay(late, lent.id)).toEqual({ ok: false, issues: [{ field: 'debt_id', message: 'Debt is closed' }] });
    const byHand = addDebt(services, { direction: 'lent' });
    expect(repay(late, byHand.id)).toEqual({
      ok: false,
      issues: [{ field: 'debt_id', message: 'Debt has no opening transaction' }],
    });
    expect(repay(late, 9999)).toMatchObject({ ok: false });
    expect(statusOf(late)).toBe('pending');
  });
});
