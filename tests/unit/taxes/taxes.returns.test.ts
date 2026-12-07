import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newTaxServices, addTax } from './helpers';

describe('TaxService tax returns', () => {
  it('a tax of any type takes a negative amount and is listed with a negative converted amount', () => {
    const { taxes, rates } = newTaxServices();
    unwrap(rates.create({ date: '2026-03-10', from_currency: 'USD', to_currency: 'EUR', rate: 0.5 }));
    const back = addTax(taxes, { original_amount: -80, original_currency: 'USD', type: 'social' });
    expect(back).toMatchObject({ original_amount: -80, type: 'social' });
    const paid = addTax(taxes);
    expect(unwrap(taxes.update(paid.id, { original_amount: -10 })).original_amount).toBe(-10);
    expect(taxes.list({ currency: 'EUR' }).items.find((tax) => tax.id === back.id)).toMatchObject({ amount: -40 });
  });

  it('the summary total is what was paid less what came back, in the chosen currency', () => {
    const { taxes, rates } = newTaxServices();
    unwrap(rates.create({ date: '2026-03-10', from_currency: 'USD', to_currency: 'EUR', rate: 0.5 }));
    addTax(taxes, { original_amount: 100 });
    addTax(taxes, { original_amount: -30 });
    addTax(taxes, { original_amount: -20, original_currency: 'USD' });
    expect(taxes.list({ currency: 'EUR' }).summary).toMatchObject({ totalAmount: 60, currency: 'EUR' });
  });

  it('refund selects the returns or the others, a tax of zero among the others, also for delete and export', () => {
    const { taxes } = newTaxServices();
    const paid = addTax(taxes, { original_amount: 100 });
    const zero = addTax(taxes, { original_amount: 0 });
    const back = addTax(taxes, { original_amount: -0.01 });
    const ids = (refund?: boolean) => taxes.list({ refund, sortBy: 'id', sortOrder: 'asc' }).items.map((t) => t.id);
    expect(ids(true)).toEqual([back.id]);
    expect(ids(false)).toEqual([paid.id, zero.id]);
    expect(ids()).toEqual([paid.id, zero.id, back.id]);
    expect(unwrap(taxes.export({ refund: true }, ['original_amount']))).toEqual([['original_amount'], ['-0.01']]);
    expect(unwrap(taxes.batchDelete({ refund: true }))).toMatchObject({ deleted: 1 });
    expect(ids()).toEqual([paid.id, zero.id]);
  });

  it('sorted by the amount, returns come below payments; a search for 120 finds the tax and the return of it', () => {
    const { taxes } = newTaxServices();
    const paid = addTax(taxes, { original_amount: 120 });
    const back = addTax(taxes, { original_amount: -120 });
    const small = addTax(taxes, { original_amount: 5 });
    const sorted = taxes.list({ sortBy: 'original_amount', sortOrder: 'asc' }).items.map((tax) => tax.id);
    expect(sorted).toEqual([back.id, small.id, paid.id]);
    expect(taxes.list({ search: '120', sortBy: 'id', sortOrder: 'asc' }).items.map((tax) => tax.id)).toEqual([
      paid.id,
      back.id,
    ]);
  });

  it('export writes a return with its minus, and import reads a negative amount as a return of the type of its row', () => {
    const { taxes, rates } = newTaxServices();
    unwrap(rates.create({ date: '2026-03-10', from_currency: 'USD', to_currency: 'EUR', rate: 0.5 }));
    const header = ['date', 'original_amount', 'original_currency', 'type'];
    const result = taxes.import([header, ['2026-03-10', '-80', 'USD', 'Social'], ['2026-03-10', '−7,5', 'USD', '']]);
    expect([result.imported, result.failed]).toEqual([2, 0]);
    const columns = ['original_amount', 'type', 'amount'] as const;
    expect(
      unwrap(taxes.export({ currency: 'EUR', sortBy: 'original_amount', sortOrder: 'asc' }, [...columns])),
    ).toEqual([[...columns], ['-80', 'Social', '-40'], ['-7.5', 'Unknown', '-3.75']]);
  });

  it('an import of a return and a payment that differ only in sign adds both', () => {
    const { taxes } = newTaxServices();
    const header = ['date', 'original_amount', 'original_currency'];
    const result = taxes.import([header, ['2026-03-10', '50', 'EUR'], ['2026-03-10', '-50', 'EUR']]);
    expect(result).toMatchObject({ imported: 2, duplicates: 0 });
    expect(taxes.import([header, ['2026-03-10', '-50', 'EUR']])).toMatchObject({ imported: 0, duplicates: 1 });
  });

  it('a tax return takes the base of its original, and a change of the base of the original reaches it', () => {
    const { taxes } = newTaxServices();
    const paid = addTax(taxes, { original_amount: 100, base: 'incomes' });
    const back = addTax(taxes, { original_amount: -20, refund_of_id: paid.id, base: 'dividends' });
    expect(back.base).toBe('incomes');
    unwrap(taxes.update(paid.id, { base: 'investments' }));
    expect(taxes.get(back.id)?.base).toBe('investments');
    expect(taxes.update(back.id, { base: 'dividends' })).toEqual({
      ok: false,
      issues: [{ field: 'base', message: 'Follows the linked tax' }],
    });
  });
});
