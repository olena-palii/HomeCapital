import { describe, it, expect } from 'vitest';
import { addRate, debtsSetup, unwrap } from './helpers';

describe('DebtService.records', () => {
  it('lists the opening and the repayments oldest first, in their currency and in the currency of the debt', () => {
    const { services, tx, open, repay } = debtsSetup();
    const opening = tx({ date: '2026-03-01', amount: -500, description: 'Anna' });
    const debt = open(opening, { direction: 'lent' });
    addRate(services, '2026-03-10', 'USD', 'EUR', 0.9);
    const second = tx({ date: '2026-03-10', amount: 100, currency: 'USD', description: 'From Anna' });
    const first = tx({ date: '2026-03-05', amount: 50, description: 'Anna back' });
    unwrap(repay(second, debt.id));
    unwrap(repay(first, debt.id));
    const lines = services.debts.records(debt.id);
    expect(lines.map(({ id, ...line }) => (void id, line))).toEqual([
      {
        kind: 'opening',
        transaction_id: opening,
        date: '2026-03-01',
        description: 'Anna',
        original_amount: 500,
        original_currency: 'EUR',
        amount: 500,
        rate_match: 'exact',
      },
      {
        kind: 'repayment',
        transaction_id: first,
        date: '2026-03-05',
        description: 'Anna back',
        original_amount: 50,
        original_currency: 'EUR',
        amount: 50,
        rate_match: 'exact',
      },
      {
        kind: 'repayment',
        transaction_id: second,
        date: '2026-03-10',
        description: 'From Anna',
        original_amount: 100,
        original_currency: 'USD',
        amount: 90,
        rate_match: 'exact',
      },
    ]);
    expect(services.debts.records(9999)).toEqual([]);
  });
});
