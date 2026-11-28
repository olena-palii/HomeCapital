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
  it('a tax without a type is unknown; other is rejected with the list of types', () => {
    const { taxes } = newTaxServices();
    expect(addTax(taxes).type).toBe('unknown');
    const res = taxes.create({ date: '2026-03-10', original_amount: 10, original_currency: 'EUR', type: 'other' });
    expect(res).toMatchObject({ ok: false, issues: [{ field: 'type' }] });
    const message = res.ok ? '' : res.issues[0].message;
    for (const type of ['tax', 'social', 'medical', 'military', 'unknown']) expect(message).toContain(type);
  });
});

describe('TaxService.import', () => {
  const HEADER = ['date', 'original_amount', 'original_currency', 'country', 'type'];

  it('reads Taxes and MILITARY as their types and a blank type as unknown', () => {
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
      'unknown',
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
    expect(taxes.get(untouched.id)).toMatchObject({ country: null, type: 'unknown', original_currency: 'EUR' });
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

describe('TaxService year', () => {
  const eur = { currency: 'EUR' };

  it('a tax without a year lists tax_year as the year of its date; with a year, that year', () => {
    const { taxes } = newTaxServices();
    const plain = addTax(taxes, { date: '2026-03-10' });
    const paidFor = addTax(taxes, { date: '2026-03-10', year: 2025 });
    const byId = new Map(taxes.list(eur).items.map((t) => [t.id, t]));
    expect(byId.get(plain.id)).toMatchObject({ year: null, tax_year: 2026 });
    expect(byId.get(paidFor.id)).toMatchObject({ year: 2025, tax_year: 2025 });
  });

  it('a tax has its tax_year when read alone and when listed without a currency chosen', () => {
    const { taxes } = newTaxServices();
    const plain = addTax(taxes);
    const paidFor = addTax(taxes, { year: 2025 });
    expect(taxes.get(plain.id)).toMatchObject({ year: null, tax_year: 2026 });
    expect(taxes.get(paidFor.id)).toMatchObject({ year: 2025, tax_year: 2025 });
    const byId = new Map(taxes.list().items.map((row) => [row.id, row.tax_year]));
    expect([byId.get(plain.id), byId.get(paidFor.id)]).toEqual([2026, 2025]);
  });

  it('changing the year or the date of a tax changes its tax_year', () => {
    const { taxes } = newTaxServices();
    const tax = addTax(taxes, { year: 2025 });
    expect(unwrap(taxes.update(tax.id, { year: null }))).toMatchObject({ tax_year: 2026 });
    expect(unwrap(taxes.update(tax.id, { date: '2024-12-31' }))).toMatchObject({ tax_year: 2024 });
    expect(unwrap(taxes.update(tax.id, { year: 2023 }))).toMatchObject({ tax_year: 2023 });
  });

  it('a year before 1999 or after the current year is rejected', () => {
    const { taxes } = newTaxServices();
    const create = (year: number) =>
      taxes.create({ date: '2026-03-10', original_amount: 10, original_currency: 'EUR', year });
    expect(create(1998)).toMatchObject({ ok: false, issues: [{ field: 'year' }] });
    expect(create(2027)).toMatchObject({ ok: false, issues: [{ field: 'year' }] });
    expect(create(1999)).toMatchObject({ ok: true });
    expect(create(2026)).toMatchObject({ ok: true });
  });

  it('yearBy tax_year with a 2025 range lists a tax paid on 2026-03-10 for 2025, and the summary counts it', () => {
    const { taxes } = newTaxServices();
    const late = addTax(taxes, { date: '2026-03-10', year: 2025, original_amount: 30 });
    const inYear = addTax(taxes, { date: '2025-06-01', original_amount: 5 });
    const early = addTax(taxes, { date: '2025-07-01', year: 2024, original_amount: 7 });
    const range = { date_from: '2025-01-01', date_to: '2025-12-31' };
    const ids = (filter: object) =>
      taxes
        .list({ ...eur, ...filter })
        .items.map((t) => t.id)
        .sort();

    expect(ids(range)).toEqual([inYear.id, early.id].sort());
    expect(ids({ ...range, yearBy: 'tax_year' })).toEqual([late.id, inYear.id].sort());
    expect(taxes.list({ ...eur, ...range, yearBy: 'tax_year' }).summary).toMatchObject({ currency: 'EUR' });
  });

  it('yearBy tax_year also selects for batch update and export with a filter selection', () => {
    const { taxes } = newTaxServices();
    const late = addTax(taxes, { date: '2026-03-10', year: 2025 });
    const other = addTax(taxes, { date: '2025-07-01', year: 2024 });
    const selection = { date_from: '2025-01-01', date_to: '2025-12-31', yearBy: 'tax_year' as const };
    expect(unwrap(taxes.export({ ...selection, currency: 'EUR' }, ['date']))).toEqual([['date'], ['2026-03-10']]);
    expect(unwrap(taxes.batchUpdate(selection, { description: 'x' }))).toEqual({ updated: 1 });
    expect(taxes.get(late.id)?.description).toBe('x');
    expect(taxes.get(other.id)?.description).toBeNull();
  });

  it('yearBy tax_year selects for batch delete and for the values the selection shares', () => {
    const { taxes } = newTaxServices();
    const late = addTax(taxes, { date: '2026-03-10', year: 2025, type: 'social' });
    const other = addTax(taxes, { date: '2025-07-01', year: 2024 });
    const selection = { date_from: '2025-01-01', date_to: '2025-12-31', yearBy: 'tax_year' as const };
    expect(unwrap(taxes.batchValues(selection))).toMatchObject({ date: '2026-03-10', type: 'social' });
    expect(unwrap(taxes.batchDelete(selection))).toMatchObject({ deleted: 1 });
    expect(taxes.get(late.id)).toBeNull();
    expect(taxes.get(other.id)).not.toBeNull();
  });

  it('by tax year, a range open on one side selects the tax years from or up to its bound', () => {
    const { taxes } = newTaxServices();
    const y2024 = addTax(taxes, { date: '2025-07-01', year: 2024 });
    const y2025 = addTax(taxes, { date: '2026-03-10', year: 2025 });
    const y2026 = addTax(taxes, { date: '2026-03-10' });
    const ids = (filter: object) =>
      taxes
        .list({ ...filter, yearBy: 'tax_year' })
        .items.map((t) => t.id)
        .sort();
    expect(ids({ date_from: '2025-01-01' })).toEqual([y2025.id, y2026.id].sort());
    expect(ids({ date_to: '2025-12-31' })).toEqual([y2024.id, y2025.id].sort());
  });

  it('batch update sets the year of every selected tax, and an empty year gives the year of the date back', () => {
    const { taxes } = newTaxServices();
    const a = addTax(taxes);
    const b = addTax(taxes, { year: 2024 });
    expect(unwrap(taxes.batchValues([b.id]))).toMatchObject({ year: 2024 });
    expect(unwrap(taxes.batchValues([a.id, b.id]))).toMatchObject({ year: null });
    expect(unwrap(taxes.batchUpdate([a.id, b.id], { year: 2025 }))).toEqual({ updated: 2 });
    expect([a, b].map((tax) => taxes.get(tax.id)?.tax_year)).toEqual([2025, 2025]);
    expect(taxes.batchUpdate([a.id, b.id], { year: 1998 })).toMatchObject({ ok: false });
    expect(unwrap(taxes.batchUpdate([a.id, b.id], { year: null }))).toEqual({ updated: 2 });
    expect([a, b].map((tax) => taxes.get(tax.id))).toMatchObject([
      { year: null, tax_year: 2026 },
      { year: null, tax_year: 2026 },
    ]);
  });

  it('tax_year cannot be sent: create, update, and import ignore it, and batch update rejects it', () => {
    const { taxes } = newTaxServices();
    const tax = addTax(taxes, { tax_year: 2001 });
    expect(tax.tax_year).toBe(2026);
    expect(unwrap(taxes.update(tax.id, { tax_year: 2001 } as object)).tax_year).toBe(2026);
    expect(taxes.batchUpdate([tax.id], { tax_year: 2001 } as object)).toMatchObject({ ok: false });
    const result = taxes.import([
      ['date', 'original_amount', 'original_currency', 'tax_year'],
      ['2026-03-01', '5', 'EUR', '2001'],
    ]);
    expect(result).toMatchObject({ imported: 1, failed: 0 });
    expect(taxes.list().items.map((row) => row.tax_year)).toEqual([2026, 2026]);
  });

  it('a month stays selected by date even with yearBy tax_year', () => {
    const { taxes } = newTaxServices();
    const march = addTax(taxes, { date: '2025-03-10', year: 2024 });
    addTax(taxes, { date: '2025-04-10' });
    const list = taxes.list({ ...eur, date_from: '2025-03-01', date_to: '2025-03-31', yearBy: 'tax_year' });
    expect(list.items.map((t) => t.id)).toEqual([march.id]);
  });

  it('import and export read and write Year; a blank cell is no year', () => {
    const { taxes } = newTaxServices();
    const result = taxes.import([
      ['date', 'original_amount', 'original_currency', 'year'],
      ['2026-03-01', '5', 'EUR', '2025'],
      ['2026-03-02', '6', 'EUR', ''],
    ]);
    expect(result).toMatchObject({ imported: 2, failed: 0 });
    expect(unwrap(taxes.export({}, ['date', 'year']))).toEqual([
      ['date', 'year'],
      ['2026-03-02', ''],
      ['2026-03-01', '2025'],
    ]);
  });
});

describe('TaxService record', () => {
  it('create and update take the record; two records are rejected, and so is an id of no record', () => {
    const services = newTaxServices();
    const category = unwrap(services.incomeCategories.create({ name: 'Salary' }));
    const income = unwrap(
      services.incomes.create({
        date: '2026-03-10',
        original_amount: 500,
        original_currency: 'EUR',
        category_id: category.id,
      }),
    );
    const tax = addTax(services.taxes, { income_id: income.id, country: 'DE', withheld: true });
    expect(tax).toMatchObject({ income_id: income.id, dividend_id: null, country: 'DE' });
    expect(services.taxes.update(tax.id, { dividend_id: 3 })).toEqual({
      ok: false,
      issues: [{ field: 'dividend_id', message: 'A tax is linked to one record' }],
    });
    expect(services.taxes.update(tax.id, { income_id: 99 })).toEqual({
      ok: false,
      issues: [{ field: 'income_id', message: 'Not found id=99' }],
    });
    expect(unwrap(services.taxes.update(tax.id, { income_id: null }))).toMatchObject({ income_id: null });
    expect(services.taxes.list({ linked: false }).total).toBe(1);
  });
});
