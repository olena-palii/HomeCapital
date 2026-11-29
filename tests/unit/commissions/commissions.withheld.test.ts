import { describe, it, expect } from 'vitest';
import type { CommissionField } from '@services';
import { unwrap } from '../helpers';
import { feesSetup } from '../fees/helpers';
import { newCommissionServices, addCommission } from './helpers';

describe('CommissionService withholding commission', () => {
  it('a commission is a withholding commission unless it says not; the list filters by it', () => {
    const services = newCommissionServices();
    const { commissions } = services;
    const held = addCommission(services);
    const plain = addCommission(services, { withheld: false });
    expect([held.withheld, plain.withheld]).toEqual([true, false]);
    expect(commissions.list({ withheld: 'yes' }).items.map((row) => row.id)).toEqual([held.id]);
    expect(commissions.list({ withheld: 'no' }).items.map((row) => row.id)).toEqual([plain.id]);
    expect(unwrap(commissions.update(plain.id, { withheld: true })).withheld).toBe(true);
  });

  it('import reads withheld as yes or no, blank and missing as yes; export writes it, and the file imports back', () => {
    const { commissions } = newCommissionServices();
    const header = ['date', 'original_amount', 'original_currency', 'withheld'];
    const result = commissions.import([
      header,
      ['2026-03-10', '10', 'EUR', 'no'],
      ['2026-03-11', '10', 'EUR', 'Yes'],
      ['2026-03-12', '10', 'EUR', ''],
    ]);
    expect([result.imported, result.failed]).toEqual([3, 0]);
    expect(commissions.import([header.slice(0, 3), ['2026-03-13', '10', 'EUR']]).imported).toBe(1);
    const listed = commissions.list({ sortBy: 'date', sortOrder: 'asc' }).items.map((row) => row.withheld);
    expect(listed).toEqual([false, true, true, true]);
    const file = unwrap(commissions.export({ sortBy: 'date', sortOrder: 'asc' }, header as CommissionField[]));
    expect(file.slice(1).map((row) => row[3])).toEqual(['No', 'Yes', 'Yes', 'Yes']);
    expect(commissions.import(file)).toMatchObject({ imported: 0, duplicates: 4 });
    expect(commissions.describe().importFields.optional).toContain('withheld');
  });

  it('only a withholding commission is linked to a record: from the fees, and in a write', () => {
    const { services, income, commission } = feesSetup();
    const paid = income();
    const plain = commission({ withheld: false });
    const issue = { message: 'Only a withholding commission is linked to a record' };
    expect(services.fees.link('commissions', [plain.id], 'incomes', paid.id)).toEqual({ ok: false, issues: [issue] });
    expect(services.commissions.update(plain.id, { income_id: paid.id })).toEqual({
      ok: false,
      issues: [{ field: 'income_id', ...issue }],
    });
    expect(
      services.commissions.create({
        date: '2026-03-10',
        original_amount: 1,
        original_currency: 'EUR',
        withheld: false,
        income_id: paid.id,
      }),
    ).toMatchObject({ ok: false });
    expect(unwrap(services.commissions.update(plain.id, { withheld: true, income_id: paid.id })).income_id).toBe(
      paid.id,
    );
    // A patch that takes the mark away and names a record says two things at once: it is rejected, not half done.
    expect(services.commissions.update(plain.id, { withheld: false, income_id: paid.id })).toEqual({
      ok: false,
      issues: [{ field: 'income_id', ...issue }],
    });
    expect(services.commissions.get(plain.id)).toMatchObject({ withheld: true, income_id: paid.id });
    expect(services.fees.unlink('commissions', [plain.id])).toEqual({ ok: true, data: 1 });
  });

  it('a commission that stops being a withholding commission loses its record, also in a bulk update, with its refunds', () => {
    const { services, income, commission, feesOf } = feesSetup();
    const paid = income();
    const [one, two, kept] = [commission(), commission(), commission()];
    unwrap(services.fees.link('commissions', [one.id, two.id, kept.id], 'incomes', paid.id));
    const refund = commission({ original_amount: -1 });
    unwrap(services.refunds.link('commissions', refund.id, one.id));

    expect(unwrap(services.commissions.update(one.id, { withheld: false }))).toMatchObject({
      withheld: false,
      income_id: null,
    });
    expect(services.commissions.get(refund.id)?.income_id).toBeNull();
    unwrap(services.commissions.batchUpdate([two.id], { withheld: false }));

    expect(services.commissions.get(two.id)).toMatchObject({ withheld: false, income_id: null });
    expect(feesOf('incomes', paid.id)).toEqual([['commission', kept.id]]);
  });

  it('the candidates of a record are withholding commissions only, and one that is not withholding has no records', () => {
    const { services, income, commission } = feesSetup();
    const paid = income();
    const held = commission({ description: 'Wire' });
    const plain = commission({ withheld: false, description: 'Wire' });
    const ids = (search?: string) =>
      unwrap(services.fees.candidates('commissions', 'incomes', paid.id, search)).map((fee) => fee.id);
    expect(ids()).toEqual([held.id]);
    expect(ids('wire')).toEqual([held.id]);
    const records = (fee: number, search?: string) =>
      unwrap(services.fees.records('commissions', fee, 'incomes', search)).map((record) => record.id);
    expect(records(held.id)).toEqual([paid.id]);
    expect(records(plain.id)).toEqual([]);
  });

  it('Linked and Unlinked leave out the commissions that are not withholding commissions', () => {
    const { services, income, commission } = feesSetup();
    const paid = income();
    const [linked, waiting] = [commission(), commission()];
    commission({ withheld: false });
    unwrap(services.fees.link('commissions', [linked.id], 'incomes', paid.id));
    const ids = (value: boolean) => services.commissions.list({ linked: value }).items.map((row) => row.id);
    expect(ids(true)).toEqual([linked.id]);
    expect(ids(false)).toEqual([waiting.id]);
  });

  it('an External commission is a withholding commission whatever was sent, and keeps its record', () => {
    const { services, income, feesOf } = feesSetup();
    const { commissions } = services;
    const values = { date: '2026-03-10', original_amount: 1, original_currency: 'EUR' };
    const added = unwrap(commissions.create({ ...values, external: true, withheld: false }));
    expect(added.withheld).toBe(true);
    const paid = income();
    unwrap(services.fees.link('commissions', [added.id], 'incomes', paid.id));

    expect(unwrap(commissions.update(added.id, { withheld: false }))).toMatchObject({
      withheld: true,
      income_id: paid.id,
    });
    unwrap(commissions.batchUpdate([added.id], { withheld: false }));
    expect(commissions.get(added.id)).toMatchObject({ withheld: true, income_id: paid.id });
    expect(feesOf('incomes', paid.id)).toEqual([['commission', added.id]]);

    const plain = unwrap(commissions.create({ ...values, withheld: false }));
    expect(unwrap(commissions.update(plain.id, { external: true })).withheld).toBe(true);
    const another = unwrap(commissions.create({ ...values, withheld: false }));
    unwrap(commissions.batchUpdate([another.id], { external: true }));
    expect(commissions.get(another.id)?.withheld).toBe(true);

    const header = ['date', 'original_amount', 'original_currency', 'external', 'withheld'];
    expect(commissions.import([header, ['2026-03-12', '10', 'EUR', 'yes', 'no']]).imported).toBe(1);
    expect(commissions.list({ date_from: '2026-03-12', date_to: '2026-03-12' }).items[0]).toMatchObject({
      external: true,
      withheld: true,
    });

    expect(unwrap(commissions.update(another.id, { external: false }))).toMatchObject({
      external: false,
      withheld: true,
    });
  });
});
