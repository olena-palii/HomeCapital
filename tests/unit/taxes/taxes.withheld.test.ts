import { describe, it, expect } from 'vitest';
import type { TaxField } from '@services';
import { unwrap } from '../helpers';
import { feesSetup } from '../fees/helpers';
import { newTaxServices, addTax } from './helpers';

describe('TaxService withholding tax', () => {
  it('a tax is not a withholding tax unless it says so; the list filters by it', () => {
    const { taxes } = newTaxServices();
    const plain = addTax(taxes);
    const held = addTax(taxes, { withheld: true });
    expect([plain.withheld, held.withheld]).toEqual([false, true]);
    expect(taxes.list({ withheld: 'yes' }).items.map((tax) => tax.id)).toEqual([held.id]);
    expect(taxes.list({ withheld: 'no' }).items.map((tax) => tax.id)).toEqual([plain.id]);
    expect(unwrap(taxes.update(plain.id, { withheld: true })).withheld).toBe(true);
  });

  it('import reads withheld as yes or no, blank and missing as no; export writes it, and the file imports back', () => {
    const { taxes } = newTaxServices();
    const header = ['date', 'original_amount', 'original_currency', 'withheld'];
    const result = taxes.import([
      header,
      ['2026-03-10', '10', 'EUR', 'yes'],
      ['2026-03-11', '10', 'EUR', 'No'],
      ['2026-03-12', '10', 'EUR', ''],
    ]);
    expect([result.imported, result.failed]).toEqual([3, 0]);
    expect(taxes.import([header.slice(0, 3), ['2026-03-13', '10', 'EUR']]).imported).toBe(1);
    const listed = taxes.list({ sortBy: 'date', sortOrder: 'asc' }).items.map((tax) => tax.withheld);
    expect(listed).toEqual([true, false, false, false]);
    const file = unwrap(taxes.export({ sortBy: 'date', sortOrder: 'asc' }, header as TaxField[]));
    expect(file.slice(1).map((row) => row[3])).toEqual(['Yes', 'No', 'No', 'No']);
    expect(taxes.import(file)).toMatchObject({ imported: 0, duplicates: 4 });
    expect(taxes.describe().importFields.optional).toContain('withheld');
  });

  it('only a withholding tax is linked to a record: from the tax, from the record, and in a link file', () => {
    const { services, income, tax } = feesSetup();
    const paid = income();
    const plain = tax({ withheld: false });
    const issue = { message: 'Only a withholding tax is linked to a record' };
    expect(services.fees.link('taxes', [plain.id], 'incomes', paid.id)).toEqual({ ok: false, issues: [issue] });
    expect(services.taxes.update(plain.id, { income_id: paid.id })).toEqual({
      ok: false,
      issues: [{ field: 'income_id', ...issue }],
    });
    expect(
      services.taxes.create({ date: '2026-03-10', original_amount: 1, original_currency: 'EUR', income_id: paid.id }),
    ).toMatchObject({ ok: false });
    expect(unwrap(services.taxes.update(plain.id, { withheld: true, income_id: paid.id })).income_id).toBe(paid.id);
    // A patch that takes the mark away and names a record says two things at once: it is rejected, not half done.
    expect(services.taxes.update(plain.id, { withheld: false, income_id: paid.id })).toEqual({
      ok: false,
      issues: [{ field: 'income_id', ...issue }],
    });
    expect(services.taxes.get(plain.id)).toMatchObject({ withheld: true, income_id: paid.id });
  });

  it('unlink takes any tax that exists, a withholding tax or not', () => {
    const { services, tax } = feesSetup();
    const plain = tax({ withheld: false });
    expect(services.fees.unlink('taxes', [plain.id])).toEqual({ ok: true, data: 1 });
    expect(services.fees.unlink('taxes', [999])).toEqual({ ok: false, issues: [{ message: 'Not found id=999' }] });
  });

  it('a tax that stops being a withholding tax loses its record, also in a bulk update', () => {
    const { services, income, tax, feesOf } = feesSetup();
    const paid = income();
    const [one, two, kept] = [tax(), tax(), tax()];
    unwrap(services.fees.link('taxes', [one.id, two.id, kept.id], 'incomes', paid.id));

    expect(unwrap(services.taxes.update(one.id, { withheld: false }))).toMatchObject({
      withheld: false,
      income_id: null,
    });
    unwrap(services.taxes.batchUpdate([two.id], { withheld: false }));

    expect(services.taxes.get(two.id)).toMatchObject({ withheld: false, income_id: null });
    expect(feesOf('incomes', paid.id)).toEqual([['tax', kept.id]]);
  });

  it('the candidates of a record are withholding taxes only, with and without a search', () => {
    const { services, income, tax } = feesSetup();
    const paid = income({ original_amount: 1000 });
    const held = tax({ description: 'Levy' });
    tax({ withheld: false, description: 'Levy' });
    const ids = (search?: string) =>
      unwrap(services.fees.candidates('taxes', 'incomes', paid.id, search)).map((fee) => fee.id);
    expect(ids()).toEqual([held.id]);
    expect(ids('levy')).toEqual([held.id]);
  });

  it('an External tax is a withholding tax whatever was sent, and keeps its record', () => {
    const { services, income, feesOf } = feesSetup();
    const { taxes } = services;
    const values = { date: '2026-03-10', original_amount: 1, original_currency: 'EUR' };
    const added = unwrap(taxes.create({ ...values, external: true, withheld: false }));
    expect(added.withheld).toBe(true);
    const paid = income();
    unwrap(services.fees.link('taxes', [added.id], 'incomes', paid.id));

    expect(unwrap(taxes.update(added.id, { withheld: false }))).toMatchObject({ withheld: true, income_id: paid.id });
    unwrap(taxes.batchUpdate([added.id], { withheld: false }));
    expect(taxes.get(added.id)).toMatchObject({ withheld: true, income_id: paid.id });
    expect(feesOf('incomes', paid.id)).toEqual([['tax', added.id]]);

    const plain = unwrap(taxes.create(values));
    expect(unwrap(taxes.update(plain.id, { external: true })).withheld).toBe(true);
    const another = unwrap(taxes.create(values));
    unwrap(taxes.batchUpdate([another.id], { external: true }));
    expect(taxes.get(another.id)?.withheld).toBe(true);

    const header = ['date', 'original_amount', 'original_currency', 'external', 'withheld'];
    expect(taxes.import([header, ['2026-03-12', '10', 'EUR', 'yes', 'no']]).imported).toBe(1);
    expect(taxes.list({ date_from: '2026-03-12', date_to: '2026-03-12' }).items[0]).toMatchObject({
      external: true,
      withheld: true,
    });
  });

  it('a tax that stops being External stays a withholding tax', () => {
    const { taxes } = newTaxServices();
    const external = addTax(taxes, { external: true });
    expect(unwrap(taxes.update(external.id, { external: false }))).toMatchObject({ external: false, withheld: true });
  });
});
