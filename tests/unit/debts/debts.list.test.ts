import { describe, it, expect } from 'vitest';
import { addDebt, debtsSetup } from './helpers';

describe('DebtService.list', () => {
  it('lists a debt added by hand: To repay is Amount, Repaid 0, Open, and without an opening transaction', () => {
    const { services } = debtsSetup();
    const debt = addDebt(services, { name: 'Anna 2026-03', direction: 'lent', amount: 500, start: '2026-03-01' });
    expect(services.debts.list()).toEqual({
      items: [
        {
          id: debt.id,
          name: 'Anna 2026-03',
          direction: 'lent',
          currency: 'EUR',
          amount: 500,
          to_repay: 500,
          repaid: 0,
          progress: 0,
          start: '2026-03-01',
          deadline: null,
          status: 'open',
          closed_on: null,
          difference: null,
          opening_transaction_id: null,
        },
      ],
      total: 1,
      totalPages: 1,
      page: 1,
      size: 20,
    });
  });

  it('filters by Direction, Status, and no opening, sorts, and searches by the name', () => {
    const { services, tx, open } = debtsSetup();
    addDebt(services, { name: 'Anna 2026-03', direction: 'lent', amount: 300 });
    addDebt(services, { name: 'Oleh 2026-02', direction: 'borrowed', amount: 900, deadline: '2026-03-10' });
    const ivan = addDebt(services, { name: 'Ivan 2026-01', direction: 'lent', amount: 100 });
    services.debts.close(ivan.id);
    open(tx({ date: '2026-03-12', amount: 60, description: 'Bank loan' }), { direction: 'borrowed' });
    const names = (options: Parameters<typeof services.debts.list>[0]) =>
      services.debts.list(options).items.map((row) => row.name);

    expect(names({})).toEqual(['Anna 2026-03', 'Bank loan', 'Ivan 2026-01', 'Oleh 2026-02']);
    expect(names({ direction: ['lent'] })).toEqual(['Anna 2026-03', 'Ivan 2026-01']);
    expect(names({ status: ['overdue', 'closed'] })).toEqual(['Ivan 2026-01', 'Oleh 2026-02']);
    expect(names({ no_opening: true })).toEqual(['Anna 2026-03', 'Ivan 2026-01', 'Oleh 2026-02']);
    expect(names({ no_opening: false })).toEqual(['Bank loan']);
    expect(names({ sortBy: 'amount', sortOrder: 'desc' })).toEqual([
      'Oleh 2026-02',
      'Anna 2026-03',
      'Ivan 2026-01',
      'Bank loan',
    ]);
    expect(names({ sortBy: 'deadline' })).toEqual(['Oleh 2026-02', 'Anna 2026-03', 'Bank loan', 'Ivan 2026-01']);
    expect(names({ search: 'ole' })).toEqual(['Oleh 2026-02']);
    expect(services.debts.list({ size: 3, page: 2 })).toMatchObject({ total: 4, totalPages: 2, page: 2 });
    expect(() => services.debts.list({ sortBy: 'origin' as never })).toThrow('Cannot sort by "origin"');
  });
});
