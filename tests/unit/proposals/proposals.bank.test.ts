import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MARCH, bankSetup, unwrap } from '../approvals/helpers';
import { builtInOf } from './helpers';

beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-06-15T10:00:00Z') }));
afterEach(() => vi.useRealTimers());

const CHOICE = ['pending', '2 options', 'choice'];
const APPROVED = ['approved', null, null];

describe('ProposalService: reviews of the bank', () => {
  it('an import that changes the description of an approved transaction so that its rule gives another result puts it on Pending with the Choice of the new option and Keep as is, and leaves its record as it is', () => {
    const { services, approved, bank, shown, proposalOf, expenseOf, groceries, transport, uber } = bankSetup();
    approved({ id: 'T1', description: 'SILPO' });
    const before = expenseOf('T1');

    bank({ id: 'T1', description: 'UBER' });

    expect(shown('T1')).toEqual(CHOICE);
    expect(proposalOf('T1')).toMatchObject({
      label: '2 options',
      level: 'choice',
      matches: [
        {
          label: 'Expense · Transport',
          level: 'choice',
          record: { category_id: transport.id },
          rules: [{ id: uber.id, name: 'Rule UBER' }],
        },
        {
          label: 'Expense · Groceries',
          level: 'choice',
          review: 'current',
          rules: [],
        },
      ],
    });
    expect(proposalOf('T1')?.matches[0].review).toBeUndefined();
    expect(expenseOf('T1')).toEqual(before);
    expect(before.category_id).toBe(groceries.id);
    expect(services.expenses.list({ size: 10 }).items).toHaveLength(1);
  });

  it('Approve of Keep as is changes nothing, the transaction is approved, and the same import again asks nothing', () => {
    const { services, approved, bank, shown, answer, expenseOf, later } = bankSetup();
    approved({ id: 'T1', description: 'SILPO' });
    bank({ id: 'T1', description: 'UBER' });
    const before = expenseOf('T1');
    later();

    expect(answer('T1', 'Expense · Groceries')).toMatchObject({
      status: 'approved',
      approved: 1,
      approval_id: expect.any(Number) as number,
    });

    expect(expenseOf('T1')).toEqual(before);
    expect(shown('T1')).toEqual(APPROVED);
    bank({ id: 'T1', description: 'UBER' });
    expect(shown('T1')).toEqual(APPROVED);
    expect(services.expenses.list({ size: 10 }).items).toHaveLength(1);
  });

  it('Approve of the new option deletes the record and makes the one of the option, the transaction is approved', () => {
    const { services, approved, bank, shown, answer, expenseOf, transport } = bankSetup();
    approved({ id: 'T1', description: 'SILPO' });
    bank({ id: 'T1', description: 'UBER' });
    const before = expenseOf('T1');

    expect(answer('T1', 'Expense · Transport')).toMatchObject({ status: 'approved', approved: 1 });

    const after = expenseOf('T1');
    expect(after).toMatchObject({ category_id: transport.id, original_amount: 10 });
    expect(after.id).not.toBe(before.id);
    expect(services.expenses.get(before.id)).toBeNull();
    expect(services.expenses.list({ size: 10 }).items).toHaveLength(1);
    expect(shown('T1')).toEqual(APPROVED);
  });

  it('a record made by New record, and an ignored transaction, are asked about too; an ignored one is restored by the new option and stays ignored by Keep as is', () => {
    const { services, bank, shown, answer, proposalOf, expenseOf, txOf, transport, groceries } = bankSetup();
    bank({ id: 'T1', description: 'SILPO' }, { id: 'T2', description: 'Shop' }, { id: 'T3', description: 'Market' });
    const defaults = unwrap(services.transactionLinks.defaults(txOf('T1'), 'expenses'));
    unwrap(services.transactionLinks.create(txOf('T1'), 'expenses', { ...defaults, category_id: groceries.id }));
    unwrap(services.transactions.ignore([txOf('T2'), txOf('T3')]));

    bank({ id: 'T1', description: 'UBER' }, { id: 'T2', description: 'UBER 2' }, { id: 'T3', description: 'UBER 3' });

    expect([shown('T1'), shown('T2'), shown('T3')]).toEqual([CHOICE, CHOICE, CHOICE]);
    expect(proposalOf('T2')?.matches.map(({ label, action, review }) => [label, action, review])).toEqual([
      ['Expense · Transport', 'create', undefined],
      ['Ignore', 'ignore', 'current'],
    ]);
    answer('T1', 'Expense · Transport');
    answer('T2', 'Expense · Transport');
    answer('T3', 'Ignore');
    expect(expenseOf('T1').category_id).toBe(transport.id);
    expect(expenseOf('T2').category_id).toBe(transport.id);
    expect([shown('T1'), shown('T2')]).toEqual([APPROVED, APPROVED]);
    expect(shown('T3')).toEqual(['ignored', null, null]);
    expect(services.expenses.list({ size: 10 }).items).toHaveLength(2);
  });

  it('a change that keeps the result asks nothing and the record follows it, a change after which no rule fits asks nothing, and a write of a rule opens and ends no review', () => {
    const { services, approved, bank, shown, expenseOf, silpo, uber, transport } = bankSetup();
    approved(
      { id: 'T1', description: 'SILPO' },
      { id: 'T2', description: 'SILPO' },
      { id: 'T3', description: 'SILPO' },
      { id: 'T4', description: 'SILPO' },
    );

    bank({ id: 'T1', description: 'SILPO', amount: -12 }, { id: 'T2', description: 'Bolt' });
    expect([shown('T1'), shown('T2')]).toEqual([APPROVED, APPROVED]);
    expect(expenseOf('T1').original_amount).toBe(12);

    bank({ id: 'T4', description: 'UBER' });
    unwrap(
      services.rules.update(silpo.id, {
        results: [{ action: 'create', table: 'expenses', category_id: transport.id }],
      }),
    );
    unwrap(services.rules.update(uber.id, { enabled: false }));
    expect(shown('T3')).toEqual(APPROVED);
    expect(shown('T4')[0]).toBe('pending');
  });

  it('a linked option is the same as the record only with the same target', () => {
    const { services, bank, shown, proposalOf, txOf, expenseOf, ruleFor, groceries, transport } = bankSetup();
    bank(
      { id: 'P1', description: 'Shop 7', amount: -90, date: '2026-03-02' },
      { id: 'P2', description: 'Market 9', amount: -45, date: '2026-01-05' },
      { id: 'R1', description: 'Return Shop 7', amount: 45, date: '2026-03-10' },
      { id: 'R2', description: 'Back 9', amount: 45, date: '2026-03-10' },
    );
    const byHand = (id: string) => {
      const defaults = unwrap(services.transactionLinks.defaults(txOf(id), 'expenses'));
      return unwrap(services.transactionLinks.create(txOf(id), 'expenses', { ...defaults, category_id: groceries.id }));
    };
    byHand('P1');
    byHand('P2');
    const [refund] = proposalOf('R1')?.matches ?? [];
    expect(refund).toMatchObject({ linked: 'refund', target: { id: txOf('P1') } });
    unwrap(services.proposals.approve(txOf('R1'), refund.key));
    unwrap(services.refunds.link('expenses', byHand('R2').id, expenseOf('P2').id));
    // A rule of the priority of Refund of operation gives both another option too.
    ruleFor('Refund', {
      results: [{ action: 'create', table: 'expenses', category_id: transport.id }],
      level: 'suggestion',
      priority: 70,
    });

    bank(
      { id: 'R1', description: 'Refund Shop 7', amount: 45, date: '2026-03-10' },
      { id: 'R2', description: 'Refund Shop 7', amount: 45, date: '2026-03-10' },
    );

    expect(shown('R1')).toEqual(APPROVED);
    expect(shown('R2')).toEqual(['pending', '3 options', 'choice']);
    expect(proposalOf('R2')?.matches.map((match) => [match.label, match.target?.id ?? null])).toEqual([
      ['Refund of Expense · Groceries', txOf('P1')],
      ['Expense · Transport', null],
      ['Expense · Groceries', null],
    ]);
  });

  it('a later import that makes the result the same again, and the undo of the import that changed it, end the review', () => {
    const { services, approved, bank, shown } = bankSetup();
    approved({ id: 'T1', description: 'SILPO' }, { id: 'T2', description: 'SILPO' });
    bank({ id: 'T1', description: 'UBER' });
    const changed = bank({ id: 'T2', description: 'UBER' });
    expect([shown('T1'), shown('T2')]).toEqual([CHOICE, CHOICE]);

    bank({ id: 'T1', description: 'SILPO' });
    unwrap(services.statementImports.batchDelete([changed.statement_import_id as number]));

    expect([shown('T1'), shown('T2')]).toEqual([APPROVED, APPROVED]);
  });

  it('a transaction of several records whose amount changed shows the reason without a Choice, and one whose description changed is not asked about', () => {
    const { services, bank, proposalOf, recordsOf, txOf, groceries, transport } = bankSetup();
    bank({ id: 'T1', description: 'SILPO', amount: -50 }, { id: 'T2', description: 'SILPO', amount: -50 });
    for (const id of ['T1', 'T2'])
      for (const [amount, category] of [
        [30, groceries.id],
        [20, transport.id],
      ]) {
        const defaults = unwrap(services.transactionLinks.defaults(txOf(id), 'expenses'));
        unwrap(
          services.transactionLinks.create(txOf(id), 'expenses', {
            ...defaults,
            original_amount: amount,
            category_id: category,
          }),
        );
      }

    bank({ id: 'T1', description: 'SILPO', amount: -55 }, { id: 'T2', description: 'UBER', amount: -50 });

    const row = (id: string) => services.transactions.list({ id: [txOf(id)], currency: 'EUR' }).items[0];
    expect(row('T1')).toMatchObject({ status: 'pending', review: 'bank', proposal: { level: 'unmatched' } });
    expect(proposalOf('T1')?.matches).toEqual([]);
    expect(recordsOf('T1').map((record) => record.original_amount)).toEqual([30, 20]);
    expect(row('T2')).toMatchObject({ status: 'approved', review: null, proposal: null });
  });

  it('of gives the time and the fields of the last import that wrote the transaction', () => {
    const { services, approved, bank, proposalOf, txOf, later } = bankSetup();
    approved({ id: 'T1', description: 'SILPO' });
    later();
    bank({ id: 'T1', description: 'UBER', bank_status: 'done' });
    const [last] = services.transactions.history(txOf('T1'));

    expect(proposalOf('T1')?.bank).toEqual({
      at: last.imported_at,
      changes: [
        { field: 'bank_description', before: 'SILPO', after: 'UBER' },
        { field: 'bank_status', before: null, after: 'done' },
      ],
    });
    bank({ id: 'T2', description: 'SILPO' });
    expect(proposalOf('T2')?.bank).toBeUndefined();
  });

  it('a review of the bank and a review of a vacation open together give one Choice: the options of the rules, the category of the vacation when none of them is it, then Keep as is, and any answer ends both', () => {
    const setup = bankSetup();
    const { services, approved, bank, shown, proposalOf, answer, expenseOf, groceries, transport, uber } = setup;
    const vacation = unwrap(services.categories.create({ name: 'Vacation' }));
    const rule = builtInOf(setup, 'vacation');
    approved(
      { id: 'T1', description: 'SILPO' },
      { id: 'T2', description: 'SILPO' },
      { id: 'T3', description: 'SILPO' },
    );
    unwrap(
      services.proposals.saveRule(
        rule.id,
        { category_id: vacation.id, category_ids: [groceries.id], periods: [MARCH] },
        { confirmed: true },
      ),
    );
    const before = expenseOf('T2');

    bank({ id: 'T1', description: 'UBER' }, { id: 'T2', description: 'UBER' }, { id: 'T3', description: 'UBER' });

    expect(shown('T1')).toEqual(['pending', '3 options', 'choice']);
    expect(
      proposalOf('T1')?.matches.map(({ label, review, rules }) => [
        label,
        review ?? null,
        rules.map((each) => each.name),
      ]),
    ).toEqual([
      ['Expense · Transport', null, [uber.name]],
      ['Expense · Vacation', 'result', ['Built-in: Vacations']],
      ['Expense · Groceries', 'current', []],
    ]);
    answer('T1', 'Expense · Transport');
    answer('T2', 'Expense · Vacation');
    answer('T3', 'Expense · Groceries');
    expect([shown('T1'), shown('T2'), shown('T3')]).toEqual([APPROVED, APPROVED, APPROVED]);
    expect(expenseOf('T1').category_id).toBe(transport.id);
    expect(expenseOf('T2')).toMatchObject({ id: before.id, category_id: vacation.id });
    expect(expenseOf('T3').category_id).toBe(groceries.id);
  });

  it('Approve of the new option undoes what Approve linked to the old record and leaves what was linked by hand without the link', () => {
    const { services, bank, shown, proposalOf, answer, expenseOf, txOf, groceries } = bankSetup();
    bank(
      { id: 'P1', description: 'Shop 7', amount: -90, date: '2026-03-02' },
      { id: 'R1', description: 'Return Shop 7', amount: 45, date: '2026-03-10' },
      { id: 'R2', description: 'Back', amount: 20, date: '2026-03-10' },
    );
    const byHand = (id: string) => {
      const defaults = unwrap(services.transactionLinks.defaults(txOf(id), 'expenses'));
      return unwrap(services.transactionLinks.create(txOf(id), 'expenses', { ...defaults, category_id: groceries.id }));
    };
    byHand('P1');
    const [refund] = proposalOf('R1')?.matches ?? [];
    expect(refund.linked).toBe('refund');
    unwrap(services.proposals.approve(txOf('R1'), refund.key));
    const own = byHand('R2');
    unwrap(services.refunds.link('expenses', own.id, expenseOf('P1').id));
    bank({ id: 'P1', description: 'UBER 7', amount: -90, date: '2026-03-02' });

    answer('P1', 'Expense · Transport');

    expect(shown('P1')).toEqual(APPROVED);
    expect(shown('R1')[0]).toBe('pending');
    expect(unwrap(services.transactionLinks.records(txOf('R1'))).records).toEqual([]);
    expect(shown('R2')).toEqual(APPROVED);
    expect(services.expenses.get(own.id)?.refund_of_id).toBeNull();
  });

  it('batchApprove of Sure proposals and auto approval leave a review of the bank, even with a Sure option of a rule with auto approval', () => {
    const { services, approved, bank, shown, txOf, uber } = bankSetup();
    approved({ id: 'T1', description: 'SILPO' });
    unwrap(services.proposals.saveRule(uber.id, { auto_approve: true }, { confirmed: true }));

    bank({ id: 'T1', description: 'UBER' });
    expect(shown('T1')).toEqual(CHOICE);

    expect(unwrap(services.proposals.batchApprove([txOf('T1')]))).toMatchObject({ approved: 0, left: 1 });
    const saved = unwrap(services.proposals.saveRule(uber.id, { name: 'Taxi' }, { confirmed: true }));
    expect(saved).toMatchObject({ saved: true, auto_approved: null });
    expect(shown('T1')).toEqual(CHOICE);
  });

  it('the shared proposals join a review of the bank by the options of the rules, never by Keep as is', () => {
    const { services, approved, bank, shown, txOf, expenseOf, transport } = bankSetup();
    approved({ id: 'T1', description: 'SILPO' }, { id: 'T2', description: 'SILPO' });
    bank({ id: 'T1', description: 'UBER' }, { id: 'T2', description: 'UBER' }, { id: 'T3', description: 'UBER' });
    const ids = ['T1', 'T2', 'T3'].map(txOf);

    expect(services.proposals.shared([txOf('T1')]).map((each) => each.label)).toEqual(['Expense · Transport']);
    const shared = services.proposals.shared(ids);
    expect(shared.map((each) => each.label)).toEqual(['Expense · Transport']);

    expect(unwrap(services.proposals.batchApprove(ids, shared[0].key))).toMatchObject({ approved: 3, left: 0 });
    expect(['T1', 'T2', 'T3'].map(shown)).toEqual([APPROVED, APPROVED, APPROVED]);
    expect(['T1', 'T2', 'T3'].map((id) => expenseOf(id).category_id)).toEqual(Array(3).fill(transport.id));
    expect(services.expenses.list({ size: 10 }).items).toHaveLength(3);
  });

  it('Approve of the new option of a side of a transfer Approve made sends the other side back to Pending', () => {
    const { services, bank, file, privat, shown, proposalOf, answer, expenseOf, txOf, transport } = bankSetup();
    bank({ id: 'OUT', description: 'To card', amount: -500 });
    file(privat, [
      {
        bank_transaction_id: 'IN',
        bank_description: 'From card',
        original_amount: 500,
        date: '2026-03-04',
        account_number: '11112222',
      },
    ]);
    const [transfer] = proposalOf('OUT')?.matches ?? [];
    expect(transfer.linked).toBe('transfer');
    unwrap(services.proposals.approve(txOf('OUT'), transfer.key));
    expect([shown('OUT'), shown('IN')]).toEqual([APPROVED, APPROVED]);

    bank({ id: 'OUT', description: 'UBER', amount: -500 });
    answer('OUT', 'Expense · Transport');

    expect(shown('OUT')).toEqual(APPROVED);
    expect(expenseOf('OUT').category_id).toBe(transport.id);
    expect(shown('IN')[0]).toBe('pending');
    expect(unwrap(services.transactionLinks.records(txOf('IN'))).records).toEqual([]);
  });

  it('a record made by hand against the rule is not asked about when an import only updates the bank status, or changes a value that leaves the options as they were', () => {
    const { services, bank, shown, expenseOf, txOf, transport } = bankSetup();
    bank({ id: 'T1', description: 'SILPO' });
    const defaults = unwrap(services.transactionLinks.defaults(txOf('T1'), 'expenses'));
    unwrap(services.transactionLinks.create(txOf('T1'), 'expenses', { ...defaults, category_id: transport.id }));

    expect(bank({ id: 'T1', description: 'SILPO', bank_status: 'done' }).reviewed).toBe(0);
    expect(shown('T1')).toEqual(APPROVED);
    expect(bank({ id: 'T1', description: 'SILPO', bank_status: 'done', amount: -12 }).reviewed).toBe(0);
    expect(shown('T1')).toEqual(APPROVED);
    expect(expenseOf('T1')).toMatchObject({ category_id: transport.id, original_amount: 12 });
  });

  it('after Keep as is, a later import that leaves the options as they were asks nothing', () => {
    const { approved, bank, shown, answer } = bankSetup();
    approved({ id: 'T1', description: 'SILPO' });
    bank({ id: 'T1', description: 'UBER' });
    answer('T1', 'Expense · Groceries');

    expect(bank({ id: 'T1', description: 'UBER', bank_status: 'done' }).reviewed).toBe(0);
    expect(shown('T1')).toEqual(APPROVED);
  });

  it('a record made by hand against the rule is asked about when the import changes the options, such as the description, so that a rule now gives another result', () => {
    const { services, bank, shown, proposalOf, txOf, ruleFor, transport } = bankSetup();
    const pharmacy = unwrap(services.categories.create({ name: 'Pharmacy' }));
    ruleFor('MARKET', { results: [{ action: 'create', table: 'expenses', category_id: pharmacy.id }] });
    bank({ id: 'T1', description: 'SILPO' });
    const defaults = unwrap(services.transactionLinks.defaults(txOf('T1'), 'expenses'));
    unwrap(services.transactionLinks.create(txOf('T1'), 'expenses', { ...defaults, category_id: transport.id }));

    expect(bank({ id: 'T1', description: 'MARKET' }).reviewed).toBe(1);
    expect(shown('T1')).toEqual(CHOICE);
    expect(proposalOf('T1')?.matches.map((match) => match.label)).toEqual([
      'Expense · Pharmacy',
      'Expense · Transport',
    ]);
  });
});
