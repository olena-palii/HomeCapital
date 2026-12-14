import { describe, expect, it } from 'vitest';
import { builtInSetup, proposalsSetup, sideOf, unwrap } from './helpers';

/** A rule of the transaction of this description only. */
const only = (description: string) => [
  { field: 'description' as const, operator: 'is' as const, values: [description] },
];

/** The labels of the shared proposals of the transactions of these descriptions. */
const sharedOf = ({ services, tx }: Pick<ReturnType<typeof proposalsSetup>, 'services' | 'tx'>, ...of: string[]) =>
  services.proposals.shared(of.map(tx)).map((each) => each.label);

describe('ProposalService.shared', () => {
  it('a match every selected transaction has is shared, whatever its level and its rules, and one that a transaction lacks is not', () => {
    const setup = proposalsSetup();
    const { services, food, tx, addRule, proposalOf } = setup;
    const expense = { action: 'create' as const, table: 'expenses' as const, category_id: food.id };
    addRule({ name: 'Choice', conditions: only('To savings'), results: [{ action: 'ignore' }, expense] });
    addRule({ name: 'Conflict', conditions: only('Money back') });
    addRule({ name: 'Ignore it', conditions: only('Money back'), action: 'ignore' });
    addRule({ name: 'Suggestion', conditions: only('Purchase') });
    addRule({ name: 'Sure', conditions: only('Groceries'), level: 'sure' });
    const descriptions = ['To savings', 'Money back', 'Purchase', 'Groceries'];
    expect(descriptions.map((each) => proposalOf(each)?.level)).toEqual(['choice', 'conflict', 'suggestion', 'sure']);

    expect(services.proposals.shared(descriptions.map(tx))).toEqual([
      { key: proposalOf('Groceries')?.matches[0].key, label: 'Expense · Food' },
    ]);
  });

  it('several shared proposals are listed by their label, A to Z, Ignore included', () => {
    const setup = proposalsSetup();
    const { services, food, addRule } = setup;
    const trips = unwrap(services.categories.create({ name: 'Trips' }));
    const expense = (category_id: number) => ({ action: 'create' as const, table: 'expenses' as const, category_id });
    addRule({ conditions: only('Groceries'), results: [expense(trips.id), { action: 'ignore' }, expense(food.id)] });
    addRule({
      name: 'Other',
      conditions: only('Purchase'),
      results: [{ action: 'ignore' }, expense(food.id), expense(trips.id)],
    });

    expect(sharedOf(setup, 'Groceries', 'Purchase')).toEqual(['Expense · Food', 'Expense · Trips', 'Ignore']);
  });

  it('a selection with an unmatched transaction, or with one pending with a record, shares nothing', () => {
    const setup = proposalsSetup();
    const { food, addRule, link } = setup;
    addRule({ conditions: [{ field: 'amount', operator: 'less than', values: [0] }] });
    expect(sharedOf(setup, 'Groceries', 'Purchase')).toEqual(['Expense · Food']);

    expect(sharedOf(setup, 'Groceries', 'Purchase', 'Salary')).toEqual([]);

    link('Purchase', 'expenses', { original_amount: 5, category_id: food.id });
    expect(sharedOf(setup, 'Groceries', 'Purchase')).toEqual([]);
  });

  it('a selection with an approved transaction shares nothing, also with a transfer that still has a free side', () => {
    const setup = builtInSetup();
    const { services, mono, file, tx } = setup;
    file(mono, [{ bank_description: 'Cash out' }, { bank_description: 'Cash later' }]);
    unwrap(
      services.rules.create({
        name: 'Cash',
        conditions: [{ field: 'description', operator: 'contains', values: ['cash'] }],
        results: [{ action: 'ignore' }],
        level: 'suggestion',
      }),
    );
    expect(sharedOf(setup, 'Cash out', 'Cash later')).toEqual(['Ignore']);

    sideOf(setup, tx('Cash out'));

    expect(sharedOf(setup, 'Cash out', 'Cash later')).toEqual([]);
  });

  it('a match with a target is not shared, also when every transaction has the same target', () => {
    const setup = builtInSetup();
    const { mono, privat, file, proposalOf } = setup;
    file(mono, [
      { bank_description: 'Out', original_amount: -500 },
      { bank_description: 'Main out', original_amount: -500, account_number: '26205678' },
    ]);
    file(privat, [{ bank_description: 'In', original_amount: 500, account_number: '11112222' }]);
    const [out, main] = ['Out', 'Main out'].map((each) => proposalOf(each)?.matches ?? []);
    expect(out).toHaveLength(1);
    expect([out[0].key, out[0].target?.id]).toEqual([main[0].key, setup.tx('In')]);

    expect(sharedOf(setup, 'Out', 'Main out')).toEqual([]);
    expect(sharedOf(setup, 'Out')).toEqual([]);
  });

  it('two results with the same label and other values are not one shared proposal', () => {
    const setup = builtInSetup();
    const { mono, privat, file, proposalOf } = setup;
    file(mono, [
      { bank_description: 'First out', original_amount: -500 },
      { bank_description: 'Second out', original_amount: -70 },
    ]);
    file(privat, [
      { bank_description: 'First in', original_amount: 500, account_number: '11112222' },
      { bank_description: 'Second in', original_amount: 70, account_number: '11112222' },
    ]);
    const [first, second] = ['First out', 'Second out'].map((each) => proposalOf(each)?.matches ?? []);
    expect([first, second].map((matches) => matches.map(({ label }) => label))).toEqual([
      ['Transfer to Privat Card'],
      ['Transfer to Privat Card'],
    ]);
    expect(first[0].key).not.toBe(second[0].key);

    expect(sharedOf(setup, 'First out', 'Second out')).toEqual([]);
  });

  it('a match left out by a rule of a higher priority is not shared', () => {
    const setup = proposalsSetup();
    const { addRule } = setup;
    addRule({ conditions: [{ field: 'amount', operator: 'less than', values: [0] }] });
    expect(sharedOf(setup, 'Groceries', 'Purchase')).toEqual(['Expense · Food']);

    addRule({ name: 'First', conditions: only('Purchase'), action: 'ignore', priority: 10 });

    expect(sharedOf(setup, 'Groceries', 'Purchase')).toEqual([]);
  });

  it('a selection by the filters of the list, without the excluded ones, shares what the same ids share', () => {
    const setup = proposalsSetup();
    const { services, tx, addRule } = setup;
    addRule({ conditions: [{ field: 'amount', operator: 'less than', values: [-50] }] });
    const out = { status: ['pending' as const], flow: ['out' as const] };

    expect(services.proposals.shared(out)).toEqual([]);

    const shared = services.proposals.shared({ ...out, excludeIds: [tx('Groceries')] });
    expect(shared.map(({ label }) => label)).toEqual(['Expense · Food']);
    expect(shared).toEqual(services.proposals.shared(['Purchase', 'To savings'].map(tx)));
  });

  it('an empty selection shares nothing', () => {
    const { services, addRule } = proposalsSetup();
    addRule();

    expect(services.proposals.shared([])).toEqual([]);
    expect(services.proposals.shared({ search: 'no such transaction' })).toEqual([]);
  });
});
