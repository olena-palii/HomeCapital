import { describe, it, expect } from 'vitest';
import { addDebt, debtsSetup, unwrap } from './helpers';

describe('Status of a debt', () => {
  it('is Closed on the date of the repayment that reached To repay, and Open again when that repayment goes away', () => {
    const { services, tx, open, repay, undoLastImport } = debtsSetup();
    const debt = open(tx({ date: '2026-03-01', amount: -100, description: 'Anna' }), { direction: 'lent' });
    unwrap(repay(tx({ date: '2026-03-05', amount: 40 }), debt.id));
    expect(services.debts.get(debt.id)).toMatchObject({ status: 'open', closed_on: null });
    unwrap(repay(tx({ date: '2026-03-08', amount: 60 }), debt.id));
    expect(services.debts.get(debt.id)).toMatchObject({ status: 'closed', closed_on: '2026-03-08', repaid: 100 });
    undoLastImport();
    expect(services.debts.get(debt.id)).toMatchObject({ status: 'open', closed_on: null, repaid: 40 });
  });

  it('is Overdue for an open debt with a Deadline before today, never for a closed one or one without a Deadline', () => {
    const { services, tx, open, repay } = debtsSetup();
    const late = addDebt(services, { name: 'Late', start: '2026-01-01', deadline: '2026-03-14' });
    const today = addDebt(services, { name: 'Today', start: '2026-01-01', deadline: '2026-03-15' });
    const none = addDebt(services, { name: 'None', start: '2026-01-01' });
    const closed = open(tx({ date: '2026-01-01', amount: -100, description: 'Closed' }), {
      direction: 'lent',
      deadline: '2026-02-01',
    });
    unwrap(repay(tx({ date: '2026-03-01', amount: 100 }), closed.id));
    const status = (id: number) => services.debts.get(id)?.status;
    expect([late, today, none, closed].map((debt) => status(debt.id))).toEqual(['overdue', 'open', 'open', 'closed']);
  });
});
