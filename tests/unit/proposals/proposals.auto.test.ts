import { describe, expect, it } from 'vitest';
import { approvalsSetup, unwrap } from '../approvals/helpers';
import { builtInOf, importRows, wallet } from './helpers';

/**
 * `approvalsSetup` with `auto`, which stores a Sure rule of one description with auto approval, and `allow`, which
 * gives it to a built-in rule.
 */
function autoSetup() {
  const base = approvalsSetup();
  const auto = (text: string, values: Record<string, unknown> = {}) =>
    base.ruleFor(text, { auto_approve: true, ...values });
  const allow = (kind: string) => unwrap(base.services.rules.update(builtInOf(base, kind).id, { auto_approve: true }));
  return { ...base, auto, allow };
}

const IGNORE = { results: [{ action: 'ignore' }] };
const CARD = { account_number: '11112222' };

describe('ProposalService: approval at the end of an import', () => {
  it('an import approves the transactions it created whose Sure rule has auto approval, and answers how many', () => {
    const { services, auto, spend, status, shown, records } = autoSetup();
    auto('Streaming');

    const { auto_approved, imported } = spend('Streaming 1', 'Streaming 2', 'Shoes');

    expect(imported).toBe(3);
    expect(auto_approved).toEqual({ approved: 2, ignored: 0, failed: 0, approval_id: expect.any(Number) as number });
    expect(['Streaming 1', 'Streaming 2', 'Shoes'].map(status)).toEqual(['approved', 'approved', 'pending']);
    expect(records('Streaming 1')).toMatchObject([{ table: 'expenses' }]);
    expect(services.expenses.list({}).total).toBe(2);
    expect(shown('Shoes')).toEqual([null, 'unmatched']);
  });

  it('a Sure rule without auto approval, a Suggestion, a Choice, and a Conflict stay on Pending, and the import answers null when nothing was allowed', () => {
    const { services, auto, ruleFor, groceries, subscriptions, spend, shown } = autoSetup();
    const expense = (category: { id: number }) => ({ action: 'create', table: 'expenses', category_id: category.id });
    auto('Streaming');
    ruleFor('Corner shop');
    auto('Kiosk', { level: 'suggestion' });
    auto('Market', { results: [expense(groceries), expense(subscriptions)] });
    ruleFor('Film', { results: [expense(subscriptions)] });

    const { auto_approved } = spend('Corner shop', 'Kiosk', 'Market', 'Streaming Film');

    expect(auto_approved).toBeNull();
    expect(['Corner shop', 'Kiosk', 'Market', 'Streaming Film'].map(shown)).toEqual([
      ['Expense · Groceries', 'sure'],
      ['Expense · Groceries', 'suggestion'],
      ['2 options', 'choice'],
      ['Several matches', 'conflict'],
    ]);
    expect(services.approvals.ruleChoices()).toEqual([]);
  });

  it('of two rules with one equal result one Sure rule with auto approval is enough', () => {
    const { services, auto, ruleFor, spend, status, tx } = autoSetup();
    auto('Streaming');
    ruleFor('monthly');
    ruleFor('Shop');
    ruleFor('weekly', { level: 'suggestion' });

    expect(spend('Streaming monthly', 'Shop weekly').auto_approved).toMatchObject({ approved: 1 });

    expect(['Streaming monthly', 'Shop weekly'].map(status)).toEqual(['approved', 'pending']);
    expect(services.approvals.of(tx('Streaming monthly'))?.rules).toEqual(['Rule monthly', 'Rule Streaming']);
  });

  it('a match of Ignore with auto approval ignores the transaction, and is counted as ignored', () => {
    const { auto, spend, status } = autoSetup();
    auto('Card check', IGNORE);
    auto('Streaming');

    expect(spend('Card check', 'Streaming').auto_approved).toMatchObject({ approved: 1, ignored: 1, failed: 0 });

    expect(['Card check', 'Streaming'].map(status)).toEqual(['ignored', 'approved']);
  });

  it('an option Vacations added keeps the transaction on Pending', () => {
    const setup = autoSetup();
    const vacation = unwrap(setup.services.categories.create({ name: 'Vacation' }));
    unwrap(
      setup.services.rules.update(builtInOf(setup, 'vacation').id, {
        category_id: vacation.id,
        category_ids: [setup.groceries.id],
        periods: [{ date_from: '2026-03-01', date_to: '2026-03-14' }],
      }),
    );
    setup.auto('Streaming');

    const { auto_approved } = setup.spend('Streaming away', { bank_description: 'Streaming home', date: '2026-02-20' });

    expect(auto_approved).toMatchObject({ approved: 1 });
    expect(setup.shown('Streaming away')).toEqual(['2 options', 'choice']);
    expect(setup.status('Streaming home')).toBe('approved');
  });

  it('a transaction pending before the import, and one the import updated or changed, stay on Pending', () => {
    const { auto, spend, status } = autoSetup();
    const row = (id: string, values = {}) => ({
      bank_description: `Streaming ${id}`,
      bank_transaction_id: id,
      bank_status: 'hold',
      ...values,
    });
    spend(row('before'), row('updated'), row('changed'));
    auto('Streaming');

    const result = spend(row('updated', { bank_status: 'done' }), row('changed', { original_amount: -12 }), row('new'));

    expect(result).toMatchObject({ imported: 1, updated: 1, changed: 1, auto_approved: { approved: 1 } });
    expect(['before', 'updated', 'changed', 'new'].map((id) => status(`Streaming ${id}`))).toEqual([
      'pending',
      'pending',
      'pending',
      'approved',
    ]);
  });

  it('a transaction whose approval was undone stays on Pending after its file is imported again', () => {
    const { services, auto, spend, status, shown } = autoSetup();
    auto('Streaming');
    const { auto_approved } = spend('Streaming');
    unwrap(services.approvals.undo({ approval_id: [auto_approved?.approval_id as number] }));

    expect(spend('Streaming')).toMatchObject({ imported: 0, duplicates: 1, auto_approved: null });

    expect(status('Streaming')).toBe('pending');
    expect(shown('Streaming')).toEqual(['Expense · Groceries', 'sure']);
  });

  it('a rule that gets auto approval approves nothing by itself', () => {
    const { services, auto, ruleFor, spend, status } = autoSetup();
    const shop = ruleFor('Shop');
    spend('Shop', 'Streaming');

    auto('Streaming');
    unwrap(services.rules.update(shop.id, { auto_approve: true }));

    expect(['Shop', 'Streaming'].map(status)).toEqual(['pending', 'pending']);
  });

  it('a disabled rule with auto approval approves nothing', () => {
    const { auto, ruleFor, spend, status } = autoSetup();
    auto('Streaming', { enabled: false });
    ruleFor('monthly');

    expect(spend('Streaming monthly').auto_approved).toBeNull();

    expect(status('Streaming monthly')).toBe('pending');
  });

  it('a transaction a table refused stays on Pending with its proposal and is counted as failed, and the others are approved', () => {
    const { file, xtb, auto, status, shown } = autoSetup();
    auto('Dividend', { results: [{ action: 'create', table: 'dividends' }] });
    auto('Streaming');
    const usd = { original_currency: 'USD', account_number: '33334444' };

    // A dividend needs the stock its asset names.
    const refused = { ...usd, bank_description: 'Dividend', original_amount: 30 };
    const { auto_approved } = file(xtb, [refused, { ...usd, bank_description: 'Streaming' }]);

    expect(auto_approved).toMatchObject({ approved: 1, ignored: 0, failed: 1 });
    expect(['Dividend', 'Streaming'].map(status)).toEqual(['pending', 'approved']);
    expect(shown('Dividend')).toEqual(['Dividend', 'sure']);

    expect(file(xtb, [{ ...refused, date: '2026-03-04' }]).auto_approved).toEqual({
      approved: 0,
      ignored: 0,
      failed: 1,
      approval_id: null,
    });
  });
});

describe('ProposalService: linked matches at the end of an import', () => {
  const out = { bank_description: 'Out', original_amount: -500 };
  const into = { ...CARD, bank_description: 'In', original_amount: 500, date: '2026-03-04' };
  const usd = { original_currency: 'USD', date: '2026-03-08', account_number: '33334444' };
  const income = {
    ...usd,
    bank_description: 'Income',
    original_amount: 1000,
    bank_commission_amount: 2,
    bank_asset: 'AAPL',
  };
  const fee = { ...usd, bank_description: 'Fee', original_amount: -2 };
  const tax = { ...usd, bank_description: 'Tax', original_amount: -1.5, bank_asset: 'AAPL' };
  /** The values of a rule of Income of Salary. */
  const salaryOf = ({ salary }: ReturnType<typeof autoSetup>) => ({
    results: [{ action: 'create', table: 'incomes', income_category_id: salary.id }],
  });

  it('a transfer with an exact other side pending from an earlier import approves both, also when Opposite side of transfer alone has auto approval', () => {
    const { services, mono, privat, file, allow, status } = autoSetup();
    allow('transfer');
    expect(file(mono, [out]).auto_approved).toBeNull();

    expect(file(privat, [into]).auto_approved).toMatchObject({ approved: 2, ignored: 0, failed: 0 });

    expect(['Out', 'In'].map(status)).toEqual(['approved', 'approved']);
    expect(services.transfers.list({}).total).toBe(1);
  });

  it('a close transfer and one with two exact other sides stay on Pending', () => {
    const { mono, privat, file, allow, status, shown } = autoSetup();
    allow('transfer');
    file(mono, [out, { bank_description: 'Twice 1', original_amount: -70 }]);
    file(mono, [{ bank_description: 'Twice 2', original_amount: -70, account_number: '26205678' }]);

    const { auto_approved } = file(privat, [
      { ...into, date: '2026-03-11' },
      { ...into, bank_description: 'Twice in', original_amount: 70 },
    ]);

    expect(auto_approved).toBeNull();
    expect(shown('In')?.[1]).toBe('suggestion');
    expect(shown('Twice in')).toEqual(['2 options', 'choice']);
    expect(['Out', 'In', 'Twice 1', 'Twice 2', 'Twice in'].map(status)).toEqual(Array(5).fill('pending'));
  });

  it('a commission of an approved operation is approved, and one of a pending operation only when the operation is allowed too', () => {
    const approvedFirst = autoSetup();
    approvedFirst.allow('commission');
    approvedFirst.file(approvedFirst.xtb, [income]);
    approvedFirst.ruleFor('Income', salaryOf(approvedFirst));
    approvedFirst.approve('Income');
    expect(approvedFirst.file(approvedFirst.xtb, [fee]).auto_approved).toMatchObject({ approved: 1 });
    expect(approvedFirst.records('Fee')).toMatchObject([{ table: 'commissions' }]);

    const pending = autoSetup();
    pending.allow('commission');
    const rule = pending.ruleFor('Income', salaryOf(pending));
    expect(pending.file(pending.xtb, [fee, income]).auto_approved).toBeNull();
    expect(pending.shown('Fee')?.[1]).toBe('sure');
    expect(['Income', 'Fee'].map(pending.status)).toEqual(['pending', 'pending']);

    unwrap(pending.services.rules.update(rule.id, { auto_approve: true }));
    const later = (row: object) => ({ ...row, date: '2026-03-10' });
    const { auto_approved } = pending.file(pending.xtb, [
      { ...later(fee), bank_description: 'Fee 2' },
      { ...later(income), bank_description: 'Income 2' },
    ]);
    expect(auto_approved).toMatchObject({ approved: 2, failed: 0 });
    expect(['Income', 'Fee', 'Income 2', 'Fee 2'].map(pending.status)).toEqual([
      'pending',
      'pending',
      'approved',
      'approved',
    ]);
  });

  it('a commission of an operation pending from an earlier import stays on Pending with it, also when the operation is allowed', () => {
    const setup = autoSetup();
    setup.allow('commission');
    setup.file(setup.xtb, [income]);
    setup.auto('Income', salaryOf(setup));

    expect(setup.file(setup.xtb, [fee]).auto_approved).toBeNull();

    expect(setup.shown('Fee')?.[1]).toBe('sure');
    expect(['Income', 'Fee'].map(setup.status)).toEqual(['pending', 'pending']);
  });

  it('a commission, a tax, and a refund that waited for their operation are approved with it when an import brings it', () => {
    const setup = autoSetup();
    const { mono, xtb, file, allow, auto, records, status } = setup;
    for (const kind of ['commission', 'tax', 'refund']) allow(kind);
    auto('Income', salaryOf(setup));
    auto('SILPO', { conditions: [{ field: 'description', operator: 'is', values: ['SILPO'] }] });
    expect(file(xtb, [fee, tax]).auto_approved).toBeNull();
    const back = { bank_description: 'SILPO back', original_amount: 45, date: '2026-03-10' };
    expect(file(mono, [back]).auto_approved).toBeNull();

    expect(file(xtb, [income]).auto_approved).toMatchObject({ approved: 3, failed: 0 });
    const shop = { bank_description: 'SILPO', original_amount: -45, date: '2026-03-02' };
    expect(file(mono, [shop]).auto_approved).toMatchObject({ approved: 2, failed: 0 });

    expect(['Income', 'Fee', 'Tax', 'SILPO', 'SILPO back'].map(status)).toEqual(Array(5).fill('approved'));
    expect(['Fee', 'Tax'].map((name) => records(name)[0])).toMatchObject([
      { table: 'commissions' },
      { table: 'taxes' },
    ]);
  });

  it('a commission that waited for its operation stays on Pending when its own rule or that of the operation has no auto approval', () => {
    const own = autoSetup();
    own.auto('Income', salaryOf(own));
    own.file(own.xtb, [fee]);
    expect(own.file(own.xtb, [income]).auto_approved).toMatchObject({ approved: 1 });
    expect(['Income', 'Fee'].map(own.status)).toEqual(['approved', 'pending']);

    const operation = autoSetup();
    operation.allow('commission');
    operation.ruleFor('Income', salaryOf(operation));
    operation.file(operation.xtb, [fee]);
    expect(operation.file(operation.xtb, [income]).auto_approved).toBeNull();
    expect(operation.shown('Fee')?.[1]).toBe('sure');
    expect(['Income', 'Fee'].map(operation.status)).toEqual(['pending', 'pending']);
  });

  it('a commission that waited with one side of a transfer is approved when an import brings the other side', () => {
    const setup = autoSetup();
    const { services, xtb, file, allow, status } = setup;
    const { account } = wallet(setup);
    allow('cash');
    allow('commission');
    const withdrawal = { ...income, bank_description: 'Withdrawal', original_amount: -300, date: '2026-03-07' };
    expect(file(xtb, [withdrawal, { ...fee, date: '2026-03-07' }]).auto_approved).toBeNull();

    const { auto_approved } = importRows(services, xtb, [
      [{ note: 'Cash', amount: 300, account, original_currency: 'USD', date: '2026-03-08' }],
    ]);

    expect(auto_approved).toMatchObject({ approved: 3, failed: 0 });
    expect(['Withdrawal', 'Fee', 'Cash'].map(status)).toEqual(['approved', 'approved', 'approved']);
  });

  it('a commission of the other side of an allowed transfer is approved with both sides, also when it is the first of the three', () => {
    const setup = autoSetup();
    const { services, xtb, trading, file, allow, status, records } = setup;
    const { account } = wallet(setup);
    allow('cash');
    allow('commission');
    file(xtb, [{ ...income, bank_description: 'Withdrawal', original_amount: -300, date: '2026-03-07' }]);

    const { auto_approved } = importRows(services, xtb, [
      [{ note: 'Fee', amount: -2, account: trading, original_currency: 'USD', date: '2026-03-07' }],
      [{ note: 'Cash', amount: 300, account, original_currency: 'USD', date: '2026-03-08' }],
    ]);

    expect(auto_approved).toMatchObject({ approved: 3, failed: 0 });
    expect(['Withdrawal', 'Fee', 'Cash'].map(status)).toEqual(['approved', 'approved', 'approved']);
    expect(records('Fee')).toMatchObject([{ table: 'commissions' }]);
  });

  it('a refund and a tax follow the operation they are linked to by the same rule', () => {
    const setup = autoSetup();
    const { mono, xtb, file, allow, auto, ruleFor, status } = setup;
    allow('refund');
    allow('tax');
    const shop = (name: string) => ({ bank_description: name, original_amount: -45, date: '2026-03-02' });
    const back = (name: string) => ({ bank_description: `${name} back`, original_amount: 45, date: '2026-03-10' });
    auto('SILPO', { conditions: [{ field: 'description', operator: 'is', values: ['SILPO'] }] });
    ruleFor('ROZETKA', { conditions: [{ field: 'description', operator: 'is', values: ['ROZETKA'] }] });

    expect(file(mono, [shop('SILPO'), back('SILPO')]).auto_approved).toMatchObject({ approved: 2 });
    expect(setup.services.expenses.list({}).total).toBe(2);
    expect(file(mono, [shop('ROZETKA'), back('ROZETKA')]).auto_approved).toBeNull();
    expect(['ROZETKA', 'ROZETKA back'].map(setup.shown).map((proposal) => proposal?.[1])).toEqual(['sure', 'sure']);

    const rule = ruleFor('Income', salaryOf(setup));
    expect(file(xtb, [income, tax]).auto_approved).toBeNull();
    expect(setup.shown('Tax')?.[1]).toBe('sure');
    unwrap(setup.services.rules.update(rule.id, { auto_approve: true }));
    const { auto_approved } = file(xtb, [
      { ...income, bank_description: 'Income 2', date: '2026-02-08' },
      { ...tax, bank_description: 'Tax 2', date: '2026-02-08' },
    ]);
    expect(auto_approved).toMatchObject({ approved: 2 });
    expect(['Income', 'Tax', 'Income 2', 'Tax 2'].map(status)).toEqual(['pending', 'pending', 'approved', 'approved']);
  });

  it('a rule of the user that takes the target of a built-in rule is asked for the permission, not the built-in rule', () => {
    const { services, mono, privat, file, allow, ruleFor, shown, status } = autoSetup();
    allow('transfer');
    const own = ruleFor('In', { results: [{ action: 'create', table: 'transfers', transfer_type: 'transfer' }] });
    file(mono, [out]);

    expect(file(privat, [into]).auto_approved).toBeNull();
    expect(shown('In')).toEqual(['Transfer from Monobank Black', 'sure']);

    unwrap(services.rules.update(own.id, { auto_approve: true }));
    file(mono, [{ ...out, bank_description: 'Away', original_amount: -60 }]);
    const { auto_approved } = file(privat, [{ ...into, bank_description: 'In 2', original_amount: 60 }]);
    expect(auto_approved).toMatchObject({ approved: 2 });
    expect(['Out', 'In', 'Away', 'In 2'].map(status)).toEqual(['pending', 'pending', 'approved', 'approved']);
  });
});
