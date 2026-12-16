import { describe, it, expect } from 'vitest';
import { builtInOf, builtInSetup, unwrap } from './helpers';
import type { BuiltInSetup } from './helpers';

describe('A rule result Debt', () => {
  it('proposes a debt only to a transaction of the sign of its Direction, and Approve opens the debt', () => {
    const setup = builtInSetup();
    const { services, mono, file, tx, shown } = setup;
    unwrap(
      services.rules.create({
        name: 'Paid for me',
        conditions: [{ field: 'description', operator: 'contains', values: ['Anna'] }],
        results: [{ action: 'create', table: 'debts', debt_direction: 'borrowed', debt_deadline_days: 30 }],
        level: 'sure',
      }),
    );
    file(mono, [
      { bank_description: 'Anna, ресторан', original_amount: 60 },
      { bank_description: 'Anna, кава', original_amount: -20 },
    ]);
    expect(shown('Anna, ресторан')).toEqual(['Debt · Borrowed', 'sure']);
    expect(shown('Anna, кава')).toEqual([null, 'unmatched']);
    unwrap(services.proposals.approve(tx('Anna, ресторан')));
    expect(services.debts.list().items).toMatchObject([
      {
        name: 'Anna, ресторан',
        direction: 'borrowed',
        amount: 60,
        to_repay: 60,
        start: '2026-03-03',
        deadline: '2026-04-02',
        opening_transaction_id: tx('Anna, ресторан'),
      },
    ]);
    expect(services.transactions.statusOf(tx('Anna, ресторан'))?.status).toBe('approved');
  });

  it('needs a Direction, and takes Deadline after (days) as a whole number of 0 or more', () => {
    const { services } = builtInSetup();
    const rule = (result: Record<string, unknown>) =>
      services.rules.create({
        name: 'Debt',
        conditions: [{ field: 'description', operator: 'contains', values: ['Anna'] }],
        results: [{ action: 'create', table: 'debts', ...result }],
      });
    expect(rule({})).toMatchObject({
      ok: false,
      issues: [{ field: 'results', message: 'Result 1: Direction is required' }],
    });
    expect(rule({ debt_direction: 'lent', debt_deadline_days: -1 })).toMatchObject({
      ok: false,
      issues: [{ field: 'results', message: 'Result 1: Deadline after (days) must be a whole number of 0 or more' }],
    });
    expect(unwrap(rule({ debt_direction: 'lent' })).results).toMatchObject([
      { table: 'debts', debt_direction: 'lent', debt_deadline_days: null, label: 'Debt · Lent' },
    ]);
  });
});

/** Opens a debt of a transaction of Black named by its description, as New record → Debt does. */
function openDebt(setup: BuiltInSetup, description: string, amount: number) {
  setup.file(setup.mono, [{ bank_description: description, original_amount: amount, date: '2026-03-01' }]);
  unwrap(setup.services.transactionLinks.create(setup.tx(description), 'debt_records', { kind: 'opening' }));
  return setup.services.debts.list({ search: description }).items[0];
}

describe('The built-in rule Debt repayment', () => {
  it('offers an open debt to a transaction of its repayment sign: Sure for the exact rest, Suggestion for a part or a close match', () => {
    const setup = builtInSetup();
    const { services, mono, file, shown, proposalOf } = setup;
    const anna = openDebt(setup, 'Anna', -100);
    file(mono, [
      { bank_description: 'Back all', original_amount: 100 },
      { bank_description: 'Back part', original_amount: 40 },
      { bank_description: 'Back more', original_amount: 104 },
      { bank_description: 'Back too much', original_amount: 106 },
      { bank_description: 'Paid out', original_amount: -100 },
    ]);
    expect(shown('Back all')).toEqual(['Repayment of Anna', 'sure']);
    expect(proposalOf('Back all')?.matches).toMatchObject([
      { table: 'debts', label: 'Repayment of Anna', rules: [{ name: 'Built-in: Debt repayment' }] },
    ]);
    expect(shown('Back part')).toEqual(['Repayment of Anna', 'suggestion']);
    expect(shown('Back more')).toEqual(['Repayment of Anna', 'suggestion']);
    expect(shown('Back too much')).toEqual([null, 'unmatched']);
    expect(shown('Paid out')).toEqual([null, 'unmatched']);
    unwrap(services.proposals.approve(setup.tx('Back part')));
    expect(services.debts.get(anna.id)).toMatchObject({ repaid: 40 });
    expect(shown('Back all')).toEqual([null, 'unmatched']);
    expect(shown('Back more')).toEqual([null, 'unmatched']);
  });

  it('gives a Choice of several debts, takes a close percent, and offers no closed debt or one without an opening', () => {
    const setup = builtInSetup();
    const { services, mono, file, shown } = setup;
    openDebt(setup, 'Anna', -100);
    const ivan = openDebt(setup, 'Ivan', -200);
    unwrap(
      services.debts.create({ name: 'Oleh', direction: 'lent', currency: 'EUR', amount: 50, start: '2026-03-01' }),
    );
    file(mono, [
      { bank_description: 'Back 50', original_amount: 50 },
      { bank_description: 'Back 115', original_amount: 115 },
    ]);
    expect(shown('Back 50')).toEqual(['2 options', 'choice']);
    expect(shown('Back 115')).toEqual(['Repayment of Ivan', 'suggestion']);
    unwrap(services.rules.update(builtInOf(setup, 'debt').id, { close_percent: 20 }));
    expect(shown('Back 115')).toEqual(['2 options', 'choice']);
    unwrap(services.debts.close(ivan.id));
    expect(shown('Back 50')).toEqual(['Repayment of Anna', 'suggestion']);
  });

  it('gives way to any other option, and auto approval takes only its exact match', () => {
    const setup = builtInSetup();
    const { services, mono, file, shown, groceries, tx } = setup;
    const anna = openDebt(setup, 'Anna', -100);
    unwrap(
      services.rules.create({
        name: 'Gifts',
        conditions: [{ field: 'description', operator: 'contains', values: ['Gift'] }],
        results: [{ action: 'create', table: 'expenses', category_id: groceries.id }],
      }),
    );
    unwrap(services.rules.update(builtInOf(setup, 'debt').id, { auto_approve: true }));
    file(mono, [
      { bank_description: 'Gift back', original_amount: 100 },
      { bank_description: 'Anna part', original_amount: 30 },
      { bank_description: 'Anna rest', original_amount: 70, date: '2026-03-04' },
    ]);
    expect(shown('Gift back')).toEqual(['Expense · Groceries', 'suggestion']);
    expect(services.transactions.statusOf(tx('Anna part'))?.status).toBe('pending');
    expect(services.transactions.statusOf(tx('Anna rest'))?.status).toBe('pending');
    file(mono, [{ bank_description: 'Anna all', original_amount: 100, date: '2026-03-05' }]);
    expect(services.transactions.statusOf(tx('Anna all'))?.status).toBe('approved');
    expect(services.debts.get(anna.id)).toMatchObject({ repaid: 100, status: 'closed' });
  });
});
