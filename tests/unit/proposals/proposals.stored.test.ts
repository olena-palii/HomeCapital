import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { createServices } from '@services';
import { memoryDb } from '@db';
import { addAccount, addBank } from '../balances/helpers';
import { FakeRatesClient, NOW } from '../rates/helpers';
import { HEADER, importInto, row } from '../transactions/helpers';
import { ruleOf } from '../rules/helpers';
import { MARCH, bankSetup, reviewsSetup } from '../approvals/helpers';
import { builtInSetup, proposalsSetup, unwrap } from './helpers';

describe('ProposalService: stored proposals', () => {
  it('a renamed category is the label of the proposals of its rules', () => {
    const { services, food, addRule, proposalOf } = proposalsSetup();
    addRule();
    expect(proposalOf('Groceries')?.label).toBe('Expense · Food');

    unwrap(services.categories.update(food.id, { name: 'Meals' }));

    expect(proposalOf('Groceries')?.label).toBe('Expense · Meals');
  });

  it('a renamed account and a renamed institution are the label of a transfer to them', () => {
    const { services, mono, privat, card, file, shown } = builtInSetup();
    file(mono, [{ bank_description: 'Out', original_amount: -500 }]);
    file(privat, [{ bank_description: 'In', original_amount: 500, account_number: '11112222' }]);
    expect(shown('Out')).toEqual(['Transfer to Privat Card', 'sure']);

    unwrap(services.accounts.update(card.id, { name: 'Gold' }));
    unwrap(services.institutions.update(privat.id, { name: 'PrivatBank' }));

    expect(shown('Out')).toEqual(['Transfer to PrivatBank Gold', 'sure']);
  });

  it('a transaction whose record is deleted has its proposal again', () => {
    const { services, food, tx, addRule, proposalOf, link } = proposalsSetup();
    addRule();
    const defaults = unwrap(services.transactionLinks.defaults(tx('Groceries'), 'expenses'));
    link('Groceries', 'expenses', { ...defaults, category_id: food.id });
    const [expense] = services.expenses.list({ size: 10 }).items;
    expect(proposalOf('Groceries')?.label ?? null).toBeNull();

    unwrap(services.expenses.delete(expense.id));

    expect(proposalOf('Groceries')?.label).toBe('Expense · Food');
  });

  it('services made again on the same database read the proposals without writing a row', () => {
    const db = memoryDb();
    const first = createServices(db, new FakeRatesClient(() => undefined), () => NOW);
    const mono = addBank(first, 'Monobank');
    const black = addAccount(first, { institution_id: mono.id, name: 'Black', currency: 'EUR' });
    const food = unwrap(first.categories.create({ name: 'Food' }));
    importInto(first, mono.id, black.id, [HEADER, row({ bank_description: 'Groceries', original_amount: '-45' })]);
    unwrap(
      first.rules.create(
        ruleOf({
          name: 'Groceries',
          conditions: [{ field: 'description', operator: 'contains', values: ['groceries'] }],
          results: [{ action: 'create', table: 'expenses', category_id: food.id }],
        }),
      ),
    );
    const changes = () => db.all<{ changes: number }>(sql`select total_changes() as changes`)[0].changes;

    const second = createServices(db, new FakeRatesClient(() => undefined), () => NOW);
    const before = changes();
    const [listed] = second.transactions.list({ currency: 'EUR', size: 10 }).items;
    const rules = second.rules.list({ size: 10 }).items;

    expect(listed.proposal).toMatchObject({ label: 'Expense · Food', level: 'suggestion' });
    expect(rules.find((rule) => rule.name === 'Groceries')?.pending).toBe(1);
    expect(changes()).toBe(before);
  });

  it('services made again on the same database read the open reviews without writing a row', () => {
    const db = memoryDb();
    const { approved, save, tx } = reviewsSetup(db);
    approved('SILPO');
    save({ periods: [MARCH] });
    const id = tx('SILPO');
    const changes = () => db.all<{ changes: number }>(sql`select total_changes() as changes`)[0].changes;

    const second = createServices(db, new FakeRatesClient(() => undefined), () => NOW);
    const before = changes();
    const [listed] = second.transactions.list({ currency: 'EUR', size: 10 }).items;

    expect(listed).toMatchObject({
      status: 'pending',
      review: 'vacation',
      proposal: { label: '2 options', level: 'choice' },
    });
    expect(unwrap(second.proposals.of(id))?.matches.map((match) => match.review)).toEqual(['result', 'current']);
    expect(changes()).toBe(before);
  });

  it('services made again on the same database read the open reviews of the bank without writing a row', () => {
    const db = memoryDb();
    const { approved, bank, txOf } = bankSetup(db);
    approved({ id: 'T1', description: 'SILPO' });
    bank({ id: 'T1', description: 'UBER' });
    const id = txOf('T1');
    const changes = () => db.all<{ changes: number }>(sql`select total_changes() as changes`)[0].changes;

    const second = createServices(db, new FakeRatesClient(() => undefined), () => NOW);
    const before = changes();
    const [listed] = second.transactions.list({ currency: 'EUR', size: 10 }).items;

    expect(listed).toMatchObject({
      status: 'pending',
      review: 'bank',
      proposal: { label: '2 options', level: 'choice' },
    });
    expect(unwrap(second.proposals.of(id))?.matches.map((match) => match.review ?? null)).toEqual([null, 'current']);
    expect(changes()).toBe(before);
  });
});
