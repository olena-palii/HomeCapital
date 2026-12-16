import { describe, it, expect } from 'vitest';
import { addDebt, debtsSetup, unwrap } from './helpers';

describe('Close and Reopen of a debt', () => {
  it('Close fixes To repay at Repaid, closes the debt today, and gives the difference: Forgiven for Lent', () => {
    const { services, tx, open, repay } = debtsSetup();
    const debt = open(tx({ date: '2026-03-01', amount: -500, description: 'Anna' }), { direction: 'lent' });
    unwrap(repay(tx({ date: '2026-03-05', amount: 300 }), debt.id));
    expect(services.debts.close(debt.id)).toMatchObject({
      ok: true,
      data: { to_repay: 300, repaid: 300, status: 'closed', closed_on: '2026-03-15', difference: -200 },
    });
    expect(services.debts.close(debt.id)).toEqual({ ok: false, issues: [{ message: 'Debt is closed' }] });
  });

  it('gives Cost of a Borrowed debt and Earned of a Lent one closed by their repayments', () => {
    const { services, tx, open, repay } = debtsSetup();
    const loan = open(tx({ date: '2026-01-01', amount: 40000, description: 'Loan iPhone' }), {
      direction: 'borrowed',
      to_repay: 44000,
    });
    unwrap(repay(tx({ date: '2026-03-01', amount: -44000 }), loan.id));
    const anna = open(tx({ date: '2026-01-01', amount: -500, description: 'Anna' }), {
      direction: 'lent',
      to_repay: 550,
    });
    unwrap(repay(tx({ date: '2026-03-02', amount: 550 }), anna.id));
    expect(services.debts.get(loan.id)).toMatchObject({ status: 'closed', closed_on: '2026-03-01', difference: 4000 });
    expect(services.debts.get(anna.id)).toMatchObject({ status: 'closed', difference: 50 });
    expect(services.debts.reopen(anna.id)).toEqual({ ok: false, issues: [{ message: 'Debt is repaid' }] });
  });

  it('Reopen removes a Close by hand, keeps the fixed To repay, and is refused for an open debt', () => {
    const { services } = debtsSetup();
    const debt = addDebt(services, { name: 'Ivan', amount: 200 });
    expect(services.debts.reopen(debt.id)).toEqual({ ok: false, issues: [{ message: 'Debt is open' }] });
    unwrap(services.debts.close(debt.id));
    expect(services.debts.reopen(debt.id)).toMatchObject({
      ok: true,
      data: { status: 'open', closed_on: null, to_repay: 0, difference: null },
    });
    unwrap(services.debts.update(debt.id, { to_repay: 150 }));
    expect(services.debts.get(debt.id)).toMatchObject({ to_repay: 150, status: 'open' });
  });
});
