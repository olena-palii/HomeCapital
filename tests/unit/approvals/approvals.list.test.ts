import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { approvalsSetup, transferOf, unwrap } from './helpers';
import type { ApprovalsSetup } from './helpers';

const later = () => vi.setSystemTime(Date.now() + 60_000);

beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-06-15T10:00:00Z') }));
afterEach(() => vi.useRealTimers());

/** The descriptions of the transactions the filters keep, A to Z. */
const listed = (setup: ApprovalsSetup, filter: object) =>
  setup.services.transactions
    .list({ ...filter, size: 100 })
    .items.map((row) => row.bank_description)
    .sort();

describe('ApprovalService: finding approvals', () => {
  it('the rules of the approvals are listed A to Z, a deleted rule by its name of then', () => {
    const setup = approvalsSetup();
    setup.spend('SILPO', 'ATB');
    setup.ruleFor('SILPO');
    const atb = setup.ruleFor('ATB');
    setup.batch('SILPO', 'ATB');
    unwrap(setup.services.rules.delete(atb.id));

    expect(setup.services.approvals.ruleChoices()).toEqual([
      { id: atb.id, name: 'Rule ATB' },
      { id: expect.any(Number) as number, name: 'Rule SILPO' },
    ]);
    expect(listed(setup, { approval_rule_id: [atb.id] })).toEqual(['ATB']);
  });

  it('the rule of an approval undone whole is not listed, nor of one whose records were deleted by hand', () => {
    const setup = approvalsSetup();
    setup.spend('SILPO 1', 'SILPO 2');
    setup.ruleFor('SILPO');
    setup.batch('SILPO 1');
    setup.batch('SILPO 2');
    setup.undo(['SILPO 1']);
    unwrap(setup.services.expenses.delete(setup.records('SILPO 2')[0].id));

    expect(setup.services.approvals.ruleChoices()).toEqual([]);
  });

  it('the filter of an approval and the filter Rule keep the transactions of the approval and of the rule, in the list and in the counts of the tabs', () => {
    const setup = approvalsSetup();
    setup.spend('SILPO 1', 'SILPO 2', 'ATB', 'Coffee');
    setup.ruleFor('SILPO');
    const atb = setup.ruleFor('ATB');
    const { approval_id } = setup.batch('SILPO 1', 'ATB');
    setup.batch('SILPO 2');

    expect(listed(setup, { approval_id: [approval_id] })).toEqual(['ATB', 'SILPO 1']);
    expect(listed(setup, { approval_id: [approval_id], approval_rule_id: [atb.id] })).toEqual(['ATB']);
    expect(setup.services.transactions.statusCounts({ approval_id: [approval_id as number] })).toEqual({
      pending: 0,
      approved: 2,
      ignored: 0,
    });
    unwrap(setup.services.approvals.undo({ approval_id: [approval_id as number], status: ['approved'] }));
    expect(['SILPO 1', 'ATB', 'SILPO 2'].map(setup.status)).toEqual(['pending', 'pending', 'approved']);
    expect(listed(setup, { approval_id: [approval_id] })).toEqual([]);
  });

  it('an ignored transaction is found by its approval until it is restored, and not after it is ignored again by hand', () => {
    const setup = approvalsSetup();
    setup.spend('Check');
    setup.ruleFor('Check', { results: [{ action: 'ignore' }] });
    const { approval_id } = setup.batch('Check');
    const filter = { approval_id: [approval_id] };

    expect(listed(setup, filter)).toEqual(['Check']);

    setup.services.transactions.restore([setup.tx('Check')]);
    expect(listed(setup, filter)).toEqual([]);

    setup.clock.add(60);
    unwrap(setup.services.transactions.ignore([setup.tx('Check')]));
    expect(listed(setup, filter)).toEqual([]);
  });

  it('the approval of a transaction names its time, its source, its rules, and whether its record was edited', () => {
    const setup = approvalsSetup();
    transferOf(setup);
    setup.spend('SILPO');
    setup.ruleFor('SILPO');
    const { approval_id } = setup.batch('SILPO', 'Out');
    const of = (description: string) => setup.services.approvals.of(setup.tx(description));

    expect(of('SILPO')).toEqual({
      approval_id,
      approved_at: Math.floor(setup.clock.now().getTime() / 1000),
      source: 'manual',
      rules: ['Rule SILPO'],
      edited: false,
    });
    expect(of('In')).toMatchObject({ approval_id, rules: ['Built-in: Opposite side of transfer'] });

    later();
    unwrap(setup.services.expenses.update(setup.records('SILPO')[0].id, { description: 'Week' }));
    expect(of('SILPO')).toMatchObject({ edited: true });

    setup.undo(['Out']);
    expect(of('Out')).toBeNull();
  });

  it('an approval with a key names the rules of the match of each transaction, not the other rules of its proposal', () => {
    const setup = approvalsSetup();
    const { services, tx, proposalOf } = setup;
    setup.spend('SILPO big', 'ATB');
    setup.ruleFor('SILPO');
    const big = setup.ruleFor('big', { results: [{ action: 'ignore' }] });
    setup.ruleFor('ATB');
    const key = proposalOf('ATB')?.matches[0].key;

    unwrap(services.proposals.batchApprove(['SILPO big', 'ATB'].map(tx), key));

    const rulesOf = (description: string) => services.approvals.of(tx(description))?.rules;
    expect([rulesOf('SILPO big'), rulesOf('ATB')]).toEqual([['Rule SILPO'], ['Rule ATB']]);
    expect(services.approvals.ruleChoices().map(({ name }) => name)).toEqual(['Rule ATB', 'Rule SILPO']);
    expect(listed(setup, { approval_rule_id: [big.id] })).toEqual([]);
  });

  it('the automatic approvals of an import are one approval with their rules, found by it and by the filter Rule', () => {
    const setup = approvalsSetup();
    const streaming = setup.ruleFor('Streaming', { auto_approve: true });
    const check = setup.ruleFor('Check', { results: [{ action: 'ignore' }], auto_approve: true });

    const { auto_approved } = setup.spend('Streaming 1', 'Streaming 2', 'Check', 'Shoes');

    const id = auto_approved?.approval_id as number;
    expect(setup.services.approvals.ruleChoices()).toEqual([
      { id: check.id, name: 'Rule Check' },
      { id: streaming.id, name: 'Rule Streaming' },
    ]);
    expect(listed(setup, { approval_id: [id] })).toEqual(['Check', 'Streaming 1', 'Streaming 2']);
    expect(listed(setup, { approval_rule_id: [streaming.id] })).toEqual(['Streaming 1', 'Streaming 2']);
    expect(setup.services.approvals.of(setup.tx('Streaming 1'))).toMatchObject({
      approval_id: id,
      rules: ['Rule Streaming'],
      edited: false,
    });
  });

  it('the undo of an import takes the approvals of its transactions with it', () => {
    const setup = approvalsSetup();
    const { statement_import_id } = setup.spend('SILPO');
    setup.ruleFor('SILPO');
    setup.batch('SILPO');

    unwrap(setup.services.statementImports.batchDelete([statement_import_id as number]));

    expect(setup.services.approvals.ruleChoices()).toEqual([]);
  });
});
