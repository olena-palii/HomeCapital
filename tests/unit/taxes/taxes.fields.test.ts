import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { addTax, newTaxServices } from './helpers';

describe('TaxService country', () => {
  it('a tax without a country is stored with none; de is stored as DE; an unknown country fails', () => {
    const { taxes } = newTaxServices();
    expect(addTax(taxes).country).toBeNull();
    expect(addTax(taxes, { country: 'de' }).country).toBe('DE');
    expect(
      taxes.create({ date: '2026-03-10', original_amount: 10, original_currency: 'EUR', country: 'xx' }),
    ).toMatchObject({ ok: false, issues: [{ field: 'country', message: 'Unknown country: XX' }] });
  });

  it('an update with a blank country clears it', () => {
    const { taxes } = newTaxServices();
    const de = addTax(taxes, { country: 'de' });
    expect(unwrap(taxes.update(de.id, { country: '' })).country).toBeNull();
  });

  it('an import reads a country in any case, fails an unknown one, and exports none as blank', () => {
    const { taxes } = newTaxServices();
    const result = taxes.import([
      ['date', 'original_amount', 'original_currency', 'country'],
      ['2026-03-01', '5', 'EUR', 'ua'],
      ['2026-03-02', '6', 'EUR', ''],
      ['2026-03-03', '7', 'EUR', 'xx'],
    ]);
    expect(result).toMatchObject({ imported: 2, failed: 1 });
    expect(result.failedRows[1]).toContain('Unknown country: XX');
    expect(unwrap(taxes.export({}, ['country']))).toEqual([['country'], [''], ['UA']]);
  });
});

describe('TaxService type', () => {
  it('a tax without a type is stored as other; an unknown type fails with the list of types', () => {
    const { taxes } = newTaxServices();
    expect(addTax(taxes).type).toBe('other');
    const res = taxes.create({ date: '2026-03-10', original_amount: 10, original_currency: 'EUR', type: 'fee' });
    expect(res).toMatchObject({ ok: false, issues: [{ field: 'type' }] });
    const message = res.ok ? '' : res.issues[0].message;
    for (const type of ['tax', 'social', 'medical', 'military', 'other']) expect(message).toContain(type);
  });
});

describe('TaxService.import', () => {
  const HEADER = ['date', 'original_amount', 'original_currency', 'country', 'type'];

  it('reads Taxes and MILITARY as their types and a blank type as other', () => {
    const { taxes } = newTaxServices();
    const result = taxes.import([
      HEADER,
      ['2026-03-01', '1', 'EUR', 'DE', 'Taxes'],
      ['2026-03-02', '2', 'EUR', 'DE', 'MILITARY'],
      ['2026-03-03', '3', 'EUR', 'DE', ''],
    ]);
    expect(result).toMatchObject({ imported: 3, failed: 0 });
    expect(taxes.list({ sortBy: 'date', sortOrder: 'asc' }).items.map((t) => t.type)).toEqual([
      'tax',
      'military',
      'other',
    ]);
  });
});

describe('TaxService.list', () => {
  it('search finds a tax by country', () => {
    const { taxes } = newTaxServices();
    const de = addTax(taxes, { country: 'DE' });
    addTax(taxes, { country: 'UA' });
    expect(taxes.list({ search: 'de' }).items.map((t) => t.id)).toEqual([de.id]);
  });

  it('the Countries and Type filters limit taxes to the chosen values', () => {
    const { taxes } = newTaxServices();
    const a = addTax(taxes, { country: 'DE', type: 'social' });
    const b = addTax(taxes, { country: 'UA', type: 'social' });
    const c = addTax(taxes, { country: 'DE', type: 'medical' });
    addTax(taxes);
    const ids = (filter: object) =>
      taxes
        .list(filter)
        .items.map((t) => t.id)
        .sort();
    expect(ids({ country: ['DE'] })).toEqual([a.id, c.id].sort());
    expect(ids({ type: ['social'] })).toEqual([a.id, b.id].sort());
    expect(ids({ country: ['DE'], type: ['social', 'medical'] })).toEqual([a.id, c.id].sort());
  });

  it("options('country') lists the countries of every tax A→Z", () => {
    const { taxes } = newTaxServices();
    addTax(taxes, { country: 'UA', date: '2025-01-01' });
    addTax(taxes, { country: 'DE' });
    addTax(taxes, { country: 'UA' });
    addTax(taxes);
    expect(taxes.options('country')).toEqual(['DE', 'UA']);
  });
});

describe('TaxService.batchUpdate', () => {
  it('changes date, original currency, country, type, and description', () => {
    const { taxes } = newTaxServices();
    const a = addTax(taxes);
    const b = addTax(taxes);
    const untouched = addTax(taxes);
    unwrap(
      taxes.batchUpdate([a.id, b.id], {
        date: '2026-02-01',
        original_currency: 'USD',
        country: 'de',
        type: 'medical',
        description: 'Bulk',
      }),
    );
    for (const t of [a, b]) {
      expect(taxes.get(t.id)).toMatchObject({
        date: '2026-02-01',
        original_currency: 'USD',
        country: 'DE',
        type: 'medical',
        description: 'Bulk',
      });
    }
    expect(taxes.get(untouched.id)).toMatchObject({ country: null, type: 'other', original_currency: 'EUR' });
  });

  it('an update or batch update that leaves the type out keeps the stored type', () => {
    const { taxes } = newTaxServices();
    const tax = addTax(taxes, { type: 'social' });
    expect(unwrap(taxes.update(tax.id, { original_amount: 7 })).type).toBe('social');
    expect(unwrap(taxes.batchUpdate([tax.id], { description: 'x' }))).toEqual({ updated: 1 });
    expect(taxes.get(tax.id)?.type).toBe('social');
  });
});

describe('TaxService import without a type', () => {
  it('a file with blank types or no Type column imported twice adds nothing the second time', () => {
    const { taxes } = newTaxServices();
    const blank = [
      ['date', 'original_amount', 'original_currency', 'type'],
      ['2026-03-01', '5', 'EUR', ''],
    ];
    const noColumn = [
      ['date', 'original_amount', 'original_currency'],
      ['2026-03-02', '6', 'EUR'],
    ];
    expect(taxes.import(blank)).toMatchObject({ imported: 1 });
    expect(taxes.import(noColumn)).toMatchObject({ imported: 1 });
    expect(taxes.import(blank)).toMatchObject({ imported: 0, duplicates: 1 });
    expect(taxes.import(noColumn)).toMatchObject({ imported: 0, duplicates: 1 });
  });
});
