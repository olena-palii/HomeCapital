import { describe, it, expect } from 'vitest';
import { refundsSetup, unwrap } from './helpers';

describe('A linked refund mirrors its original', () => {
  it('link gives a refund the category and the three flags of the expense, whatever it had', () => {
    const { services, expense } = refundsSetup();
    const clothing = unwrap(services.categories.create({ name: 'Clothing' }));
    const bought = expense({ category_id: clothing.id, mandatory: true, regular: false, subscription: true });
    const back = expense({ original_amount: -50, mandatory: false, regular: true, subscription: false });

    unwrap(services.refunds.link('expenses', back.id, bought.id));

    expect(services.expenses.get(back.id)).toMatchObject({
      category_id: clothing.id,
      mandatory: true,
      regular: false,
      subscription: true,
      original_amount: -50,
    });
  });

  it('each table mirrors its own values: category and passive, broker and stock, type with investment, withholding, and institution, type with country, year, and withholding', () => {
    const { services, add, broker } = refundsSetup();
    const bonus = unwrap(services.incomeCategories.create({ name: 'Bonus' }));
    const income = add.incomes({ category_id: bonus.id, passive: true });
    const reversal = add.incomes({ original_amount: -1, refund_of_id: income.id, passive: false });
    expect(reversal).toMatchObject({ category_id: bonus.id, passive: true });

    const dividend = add.dividends({ stock: 'MSFT' });
    const taken = add.dividends({ original_amount: -1, stock: 'AAPL' });
    unwrap(services.refunds.link('dividends', taken.id, dividend.id));
    expect(services.dividends.get(taken.id)).toMatchObject({
      broker_id: dividend.broker_id,
      stock_id: dividend.stock_id,
    });

    const commission = add.commissions({ type: 'broker', institution_id: broker.id, withheld: false });
    const refund = add.commissions({ original_amount: -1 });
    unwrap(services.refunds.link('commissions', refund.id, commission.id));
    expect(services.commissions.get(refund.id)).toMatchObject({
      type: 'broker',
      investment: true,
      withheld: false,
      institution_id: broker.id,
    });

    const tax = add.taxes({ type: 'social', country: 'DE', year: 2025, withheld: true });
    const back = add.taxes({ original_amount: -1, withheld: false });
    unwrap(services.refunds.link('taxes', back.id, tax.id));
    expect(services.taxes.get(back.id)).toMatchObject({ type: 'social', country: 'DE', year: 2025, withheld: true });
  });

  it('a linked return or refund of a fee is charged on the record of its original, and follows it to another record or to none', () => {
    const { services, add, income, dividend, feesOf } = refundsSetup();
    const [paid, other] = [income(), dividend()];
    for (const [kind, table] of [
      ['tax', 'taxes'],
      ['commission', 'commissions'],
    ] as const) {
      const fee = add[table]({ original_amount: 15 });
      unwrap(services.fees.link(table, [fee.id], 'incomes', paid.id));
      const back = add[table]({ original_amount: -5 });

      unwrap(services.refunds.link(table, back.id, fee.id));
      expect(feesOf('incomes', paid.id), table).toEqual(expect.arrayContaining([[kind, back.id]]));

      unwrap(services.fees.link(table, [fee.id], 'dividends', other.id));
      expect(services[table].get(back.id), table).toMatchObject({ income_id: null, dividend_id: other.id });
      unwrap(services.fees.unlink(table, [fee.id]));
      expect(services[table].get(back.id), table).toMatchObject({ income_id: null, dividend_id: null });

      const follows = { ok: false, issues: [{ message: `Follows the linked ${kind}` }] };
      expect(services.fees.link(table, [back.id], 'incomes', paid.id), table).toEqual(follows);
      expect(services.fees.unlink(table, [back.id]), table).toEqual(follows);
    }
  });

  it('a write of the original writes the mirrored values to its refunds, also in a bulk update', () => {
    const { services, expense, food } = refundsSetup();
    const [clothing, sport] = ['Clothing', 'Sport'].map((name) => unwrap(services.categories.create({ name })));
    const bought = expense();
    const [first, second] = [-10, -20].map((original_amount) => expense({ original_amount, refund_of_id: bought.id }));
    const categories = () => [first, second].map((row) => services.expenses.get(row.id)?.category_id);
    expect(categories()).toEqual([food.id, food.id]);

    unwrap(services.expenses.update(bought.id, { category_id: clothing.id, mandatory: true }));
    expect(categories()).toEqual([clothing.id, clothing.id]);
    expect(services.expenses.get(first.id)?.mandatory).toBe(true);

    unwrap(services.expenses.batchUpdate([bought.id], { category_id: sport.id }));
    expect(categories()).toEqual([sport.id, sport.id]);
  });

  it('update of a linked refund with a mirrored value is rejected with Follows the linked expense; its other values are updated', () => {
    const { services, expense, food } = refundsSetup();
    const clothing = unwrap(services.categories.create({ name: 'Clothing' }));
    const bought = expense();
    const back = expense({ original_amount: -10, refund_of_id: bought.id });

    expect(services.expenses.update(back.id, { category_id: clothing.id, regular: true, description: 'x' })).toEqual({
      ok: false,
      issues: [
        { field: 'category_id', message: 'Follows the linked expense' },
        { field: 'regular', message: 'Follows the linked expense' },
      ],
    });
    const sameValuesAsTheOriginal = { category_id: food.id, date: '2026-03-11' };
    expect(
      unwrap(services.expenses.update(back.id, { ...sameValuesAsTheOriginal, description: 'Back' })),
    ).toMatchObject({ category_id: food.id, date: '2026-03-11', description: 'Back', refund_of_id: bought.id });
  });

  it('batchUpdate skips the mirrored values of linked refunds, changes their other values and the other rows, and answers how many it skipped', () => {
    const { services, expense, food } = refundsSetup();
    const sport = unwrap(services.categories.create({ name: 'Sport' }));
    const [bought, plain, outside] = [expense(), expense(), expense()];
    const refundOfSelected = expense({ original_amount: -10, refund_of_id: bought.id });
    const refundOfUnselected = expense({ original_amount: -20, refund_of_id: outside.id });
    const free = expense({ original_amount: -30 });
    const selected = [bought.id, plain.id, refundOfSelected.id, refundOfUnselected.id, free.id];

    expect(unwrap(services.expenses.batchUpdate(selected, { category_id: sport.id, description: 'Sorted' }))).toEqual({
      updated: 5,
      following: 2,
    });

    const stored = (id: number) => services.expenses.get(id);
    expect([bought, plain, refundOfSelected, free].map((row) => stored(row.id)?.category_id)).toEqual(
      Array(4).fill(sport.id),
    );
    expect(stored(refundOfUnselected.id)).toMatchObject({ category_id: food.id, description: 'Sorted' });
    expect(unwrap(services.expenses.batchUpdate(selected, { description: 'Again' }))).toEqual({ updated: 5 });
  });

  it('an unlinked refund keeps its last values and takes any update again', () => {
    const { services, expense } = refundsSetup();
    const [clothing, sport] = ['Clothing', 'Sport'].map((name) => unwrap(services.categories.create({ name })));
    const bought = expense({ category_id: clothing.id });
    const back = expense({ original_amount: -10, refund_of_id: bought.id });

    unwrap(services.refunds.unlink('expenses', [back.id]));

    expect(services.expenses.get(back.id)).toMatchObject({ category_id: clothing.id, refund_of_id: null });
    expect(unwrap(services.expenses.update(back.id, { category_id: sport.id })).category_id).toBe(sport.id);
    unwrap(services.expenses.update(bought.id, { category_id: clothing.id, mandatory: true }));
    expect(services.expenses.get(back.id)).toMatchObject({ category_id: sport.id, mandatory: false });
  });

  it('a bulk update that takes withholding from a tax takes the record from its return too', () => {
    const { services, add, income } = refundsSetup();
    const paid = income();
    const tax = add.taxes({ original_amount: 15 });
    unwrap(services.fees.link('taxes', [tax.id], 'incomes', paid.id));
    const back = add.taxes({ original_amount: -5, refund_of_id: tax.id });
    expect(services.taxes.get(back.id)).toMatchObject({ withheld: true, income_id: paid.id });

    unwrap(services.taxes.batchUpdate([tax.id], { withheld: false }));

    const link = { withheld: false, income_id: null };
    expect(services.taxes.get(tax.id)).toMatchObject(link);
    expect(services.taxes.get(back.id)).toMatchObject({ ...link, refund_of_id: tax.id });
  });

  it('a bulk update that makes a commission a broker one clears the bank of its refund too, and marks it an investment', () => {
    const { services, add } = refundsSetup();
    const bank = unwrap(services.institutions.create({ name: 'Raiffeisen', kind: 'bank' }));
    const charged = add.commissions({ type: 'banking', institution_id: bank.id });
    const back = add.commissions({ original_amount: -1, refund_of_id: charged.id });
    expect(services.commissions.get(back.id)).toMatchObject({ type: 'banking', institution_id: bank.id });

    unwrap(services.commissions.batchUpdate([charged.id], { type: 'broker' }));

    const now = { type: 'broker', institution_id: null, investment: true };
    expect(services.commissions.get(charged.id)).toMatchObject(now);
    expect(services.commissions.get(back.id)).toMatchObject({ ...now, refund_of_id: charged.id });
  });

  it('a bulk update of the institution skips a linked refund of another kind of commission and changes the others', () => {
    const { services, add, broker } = refundsSetup();
    const bank = unwrap(services.institutions.create({ name: 'Raiffeisen', kind: 'bank' }));
    const banking = add.commissions({ type: 'banking' });
    const trade = add.commissions({ type: 'broker', institution_id: broker.id });
    const back = add.commissions({ original_amount: -1, refund_of_id: trade.id });

    expect(unwrap(services.commissions.batchUpdate([banking.id, back.id], { institution_id: bank.id }))).toEqual({
      updated: 1,
      following: 1,
    });

    expect(services.commissions.get(banking.id)?.institution_id).toBe(bank.id);
    expect(services.commissions.get(back.id)).toMatchObject({ type: 'broker', institution_id: broker.id });
    const brokerCommissionNoLinkedRefund = trade;
    expect(
      services.commissions.batchUpdate([banking.id, brokerCommissionNoLinkedRefund.id], { institution_id: bank.id }),
    ).toMatchObject({
      ok: false,
    });
  });

  it('a refund does not take External from its original, when linked and when the original changes', () => {
    const { services, add } = refundsSetup();
    for (const table of ['taxes', 'commissions'] as const) {
      const taxesAndCommissionsTakeTheseCallsAlike = services[table] as typeof services.taxes;
      const service = taxesAndCommissionsTakeTheseCallsAlike;
      const original = add[table]({ external: true });
      const back = add[table]({ original_amount: -50 });
      unwrap(services.refunds.link(table, back.id, original.id));
      expect(service.get(back.id)?.external, table).toBe(false);
      unwrap<Record<string, unknown>>(service.update(original.id, { external: false }));
      unwrap<Record<string, unknown>>(service.update(original.id, { external: true }));
      expect(service.get(back.id)?.external, table).toBe(false);
      expect(unwrap<Record<string, unknown>>(service.update(back.id, { external: true })).external, table).toBe(true);
    }
  });

  it('an External return or refund stays withholding whatever its fee is, and follows it again when it stops being External', () => {
    const { services, add } = refundsSetup();
    for (const table of ['taxes', 'commissions'] as const) {
      const service = services[table];
      const back = (input: Record<string, unknown> = {}) => add[table]({ original_amount: -50, ...input });
      const held = (id: number) => service.get(id)?.withheld;

      const feeNotWithholding = add[table]({ withheld: false });
      const externalOfFeeNotWithholding = back({ external: true });
      unwrap(services.refunds.link(table, externalOfFeeNotWithholding.id, feeNotWithholding.id));
      expect(held(externalOfFeeNotWithholding.id), table).toBe(true);
      unwrap<Record<string, unknown>>(service.update(feeNotWithholding.id, { description: 'Changed' }));
      expect(held(externalOfFeeNotWithholding.id), table).toBe(true);

      const feeThatStopsWithholding = add[table]({ withheld: true });
      const externalOfFeeThatStops = back({ external: true });
      unwrap(services.refunds.link(table, externalOfFeeThatStops.id, feeThatStopsWithholding.id));
      unwrap<Record<string, unknown>>(service.update(feeThatStopsWithholding.id, { withheld: false }));
      expect(service.get(externalOfFeeThatStops.id), table).toMatchObject({ external: true, withheld: true });

      const [byUpdate, byBulkUpdate] = [back(), back()];
      unwrap(services.refunds.link(table, byUpdate.id, feeNotWithholding.id));
      unwrap(services.refunds.link(table, byBulkUpdate.id, feeNotWithholding.id));
      expect([held(byUpdate.id), held(byBulkUpdate.id)], table).toEqual([false, false]);
      expect(unwrap<Record<string, unknown>>(service.update(byUpdate.id, { external: true })), table).toMatchObject({
        external: true,
        withheld: true,
      });
      unwrap(service.batchUpdate([byBulkUpdate.id], { external: true }));
      expect(service.get(byBulkUpdate.id), table).toMatchObject({ external: true, withheld: true });
      expect(unwrap<Record<string, unknown>>(service.update(byUpdate.id, { external: false })), table).toMatchObject({
        external: false,
        withheld: false,
      });
      unwrap(service.batchUpdate([byBulkUpdate.id], { external: false }));
      expect(service.get(byBulkUpdate.id), table).toMatchObject({ external: false, withheld: false });
    }
  });
});
