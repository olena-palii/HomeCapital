import { describe, expect, it } from 'vitest';
import { approvalsSetup, incomeOf, transferOf, unwrap } from '../approvals/helpers';
import { builtInOf } from './helpers';

const IGNORE = [{ action: 'ignore' as const }];

/**
 * `approvalsSetup` with `valuesOf`, a Sure rule of one description with auto approval as the dialog sends it, `save`,
 * which saves a rule, and `names`, the stored rules of the user.
 */
function saveSetup() {
  const base = approvalsSetup();
  const { services, groceries } = base;
  const valuesOf = (text: string, values: Record<string, unknown> = {}) => ({
    name: `Rule ${text}`,
    conditions: [{ field: 'description' as const, operator: 'contains' as const, values: [text] }],
    results: [{ action: 'create' as const, table: 'expenses' as const, category_id: groceries.id }],
    level: 'sure' as const,
    auto_approve: true,
    ...values,
  });
  const save = (id: number | null, values: Record<string, unknown>, confirmed = false) =>
    unwrap(services.proposals.saveRule(id, values, { confirmed }));
  const builtIn = (kind: string, confirmed = false) =>
    save(builtInOf(base, kind).id, { enabled: true, auto_approve: true }, confirmed);
  const names = () => services.rules.list({ kind: ['custom'] }).items.map((rule) => rule.name);
  return { ...base, valuesOf, save, builtIn, names };
}

describe('ProposalService: the save of a rule', () => {
  it('a save of a rule with auto approval answers how many it approves and ignores, and stores nothing until it is confirmed', () => {
    const { services, spend, valuesOf, save, names, status, shown } = saveSetup();
    spend('Streaming 1', 'Streaming 2', 'Card check', 'Shoes');

    expect(save(null, valuesOf('Streaming'))).toEqual({ saved: false, approves: 2, ignores: 0, reviews: 0 });
    expect(save(null, valuesOf('Card check', { results: IGNORE }))).toEqual({
      saved: false,
      approves: 0,
      ignores: 1,
      reviews: 0,
    });

    expect(names()).toEqual([]);
    expect(['Streaming 1', 'Streaming 2', 'Card check'].map(status)).toEqual(Array(3).fill('pending'));
    expect(shown('Streaming 1')).toEqual([null, 'unmatched']);
    expect(services.approvals.ruleChoices()).toEqual([]);
  });

  it('a confirmed save stores the rule and approves its Sure matches on Pending as one approval of a selection, which undo makes pending again', () => {
    const { services, spend, valuesOf, save, names, status } = saveSetup();
    spend('Streaming 1', 'Streaming 2', 'Shoes');

    const answer = save(null, valuesOf('Streaming'), true);

    expect(answer).toMatchObject({
      saved: true,
      rule: { name: 'Rule Streaming', auto_approve: true, pending: 0 },
      auto_approved: { approved: 2, ignored: 0, failed: 0, approval_id: expect.any(Number) as number },
    });
    expect(names()).toEqual(['Rule Streaming']);
    expect(['Streaming 1', 'Streaming 2', 'Shoes'].map(status)).toEqual(['approved', 'approved', 'pending']);

    const id = answer.saved ? (answer.auto_approved?.approval_id as number) : 0;
    expect(services.transactions.list({ approval_id: [id] }).total).toBe(2);
    expect(unwrap(services.approvals.undo({ approval_id: [id] }))).toMatchObject({ undone: 2 });
    expect(['Streaming 1', 'Streaming 2'].map(status)).toEqual(['pending', 'pending']);
  });

  it('a save stores the rule without asking when it has no auto approval, is disabled, or has nothing to approve', () => {
    const { spend, valuesOf, save, names, status } = saveSetup();
    spend('Streaming', 'Kiosk');

    for (const values of [
      valuesOf('Streaming', { name: 'Without', auto_approve: false }),
      valuesOf('Streaming', { name: 'Disabled', enabled: false }),
      valuesOf('Kiosk', { name: 'Suggestion', level: 'suggestion' }),
      valuesOf('Cinema', { name: 'Nothing' }),
    ])
      expect(save(null, values)).toMatchObject({ saved: true, auto_approved: null });

    expect(names().sort()).toEqual(['Disabled', 'Nothing', 'Suggestion', 'Without']);
    expect(['Streaming', 'Kiosk'].map(status)).toEqual(['pending', 'pending']);
  });

  it('the numbers are those of the values sent, and a stored rule keeps its values until the save is confirmed', () => {
    const { services, spend, ruleFor, valuesOf, save, status } = saveSetup();
    spend('Streaming 1', 'Streaming 2', 'Film');
    const rule = ruleFor('Streaming');

    expect(save(rule.id, { auto_approve: true })).toEqual({ saved: false, approves: 2, ignores: 0, reviews: 0 });
    expect(save(rule.id, { conditions: valuesOf('Film').conditions, auto_approve: true })).toEqual({
      saved: false,
      approves: 1,
      ignores: 0,
      reviews: 0,
    });
    expect(services.rules.get(rule.id)).toMatchObject({ auto_approve: false, conditions: rule.conditions, pending: 2 });

    save(rule.id, { conditions: valuesOf('Film').conditions, auto_approve: true }, true);
    expect(['Streaming 1', 'Streaming 2', 'Film'].map(status)).toEqual(['pending', 'pending', 'approved']);
  });

  it('a save approves only what the saved rule allows, not the Sure matches of other rules with auto approval', () => {
    const { spend, ruleFor, valuesOf, save, status } = saveSetup();
    spend('Streaming', 'Shop', 'Shop Streaming');
    ruleFor('Shop', { auto_approve: true, results: IGNORE });

    expect(save(null, valuesOf('Streaming'))).toEqual({ saved: false, approves: 1, ignores: 0, reviews: 0 });
    save(null, valuesOf('Streaming'), true);

    expect(['Streaming', 'Shop', 'Shop Streaming'].map(status)).toEqual(['approved', 'pending', 'pending']);
  });

  it('a built-in rule approves both sides of its transfers and counts both', () => {
    const setup = saveSetup();
    transferOf(setup);

    expect(setup.builtIn('transfer')).toEqual({ saved: false, approves: 2, ignores: 0, reviews: 0 });
    expect(setup.builtIn('transfer', true)).toMatchObject({ auto_approved: { approved: 2, failed: 0 } });

    expect(['Out', 'In'].map(setup.status)).toEqual(['approved', 'approved']);
  });

  it('a transfer approved before is not approved again', () => {
    const setup = saveSetup();
    transferOf(setup);
    setup.approve('In');

    expect(setup.builtIn('transfer')).toMatchObject({ saved: true, auto_approved: null });
  });

  it('a save approves the commission that waited for an operation of the rule, and leaves a commission of a pending operation', () => {
    const setup = saveSetup();
    incomeOf(setup);
    const { services, builtIn, save, status } = setup;
    const income = services.rules.list({ kind: ['custom'] }).items[0];

    // Income is pending: neither its commission nor its tax is approved, so nothing is asked.
    expect(builtIn('commission')).toMatchObject({ saved: true, auto_approved: null });
    expect(['Income', 'Fee', 'Tax'].map(status)).toEqual(Array(3).fill('pending'));

    expect(save(income.id, { auto_approve: true })).toEqual({ saved: false, approves: 2, ignores: 0, reviews: 0 });
    expect(save(income.id, { auto_approve: true }, true)).toMatchObject({ auto_approved: { approved: 2, failed: 0 } });
    expect(['Income', 'Fee', 'Tax'].map(status)).toEqual(['approved', 'approved', 'pending']);

    expect(builtIn('tax')).toEqual({ saved: false, approves: 1, ignores: 0, reviews: 0 });
  });

  it('an approval that was undone is counted and approved again by a confirmed save', () => {
    const { spend, valuesOf, save, undo, status } = saveSetup();
    const stored = save(null, valuesOf('Streaming'));
    spend('Streaming');
    undo(['Streaming']);
    expect(status('Streaming')).toBe('pending');
    const id = stored.saved ? stored.rule.id : 0;

    expect(save(id, { priority: 5 })).toEqual({ saved: false, approves: 1, ignores: 0, reviews: 0 });
    save(id, { priority: 5 }, true);

    expect(status('Streaming')).toBe('approved');
  });

  it('a refused rule answers its issues and approves nothing, and a transaction a table refused is counted as failed', () => {
    const { services, spend, valuesOf, save, status, names } = saveSetup();
    spend('Streaming', 'Dividend');

    for (const confirmed of [false, true])
      expect(services.proposals.saveRule(null, valuesOf('Streaming', { name: '' }), { confirmed })).toMatchObject({
        ok: false,
        issues: [{ field: 'name' }],
      });
    expect(names()).toEqual([]);

    // A dividend needs the stock its asset names.
    const dividend = valuesOf('Dividend', { results: [{ action: 'create', table: 'dividends' }] });
    expect(save(null, dividend, true)).toMatchObject({ saved: true, auto_approved: { approved: 0, failed: 1 } });
    expect(names()).toEqual(['Rule Dividend']);
    expect(['Streaming', 'Dividend'].map(status)).toEqual(['pending', 'pending']);
  });

  it('create, update, and the import of a rules file approve nothing', () => {
    const { services, spend, ruleFor, valuesOf, status } = saveSetup();
    spend('Streaming', 'Shop', 'Film');
    ruleFor('Streaming', { auto_approve: true });
    unwrap(services.rules.update(ruleFor('Shop').id, { auto_approve: true }));
    const results = [{ action: 'create', table: 'expenses', category: 'Groceries' }];
    const rules = [valuesOf('Film', { results })];

    expect(unwrap(services.rules.importFile(JSON.stringify(rules)))).toMatchObject({
      imported: 1,
      failed: [],
    });

    expect(['Streaming', 'Shop', 'Film'].map(status)).toEqual(Array(3).fill('pending'));
  });
});
