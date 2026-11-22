import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newRateService, FakeRatesClient, SYNC_NOW } from './helpers';

const HEADER = ['date', 'from_currency', 'to_currency', 'rate'];

describe('RateService.import', () => {
  it('import inserts new rows with origin imported', () => {
    const service = newRateService();
    const res = service.import([HEADER, ['2026-03-10', 'USD', 'UAH', '41.5'], ['2026-03-10', 'EUR', 'UAH', '45']]);
    expect(res).toMatchObject({ imported: 2, failed: 0 });
    expect(service.list().items.map((r) => [r.from_currency, r.rate, r.origin])).toEqual([
      ['EUR', 45, 'imported'],
      ['USD', 41.5, 'imported'],
    ]);
  });

  it('import counts a row with the same date, pair, and rate as a duplicate', () => {
    const service = newRateService();
    service.import([HEADER, ['2026-03-10', 'USD', 'UAH', '41.5']]);
    const res = service.import([HEADER, ['2026-03-10', 'USD', 'UAH', '41.5']]);
    expect(res).toMatchObject({ imported: 0, updated: 0, duplicates: 1, failed: 0 });
  });

  it('import overwrites a different rate for the same date and pair, counts it as updated, and sets origin imported', () => {
    const service = newRateService();
    unwrap(service.create({ date: '2026-03-10', from_currency: 'USD', to_currency: 'UAH', rate: 41 }));
    const res = service.import([HEADER, ['2026-03-10', 'USD', 'UAH', '41.5']]);
    expect(res).toMatchObject({ imported: 0, updated: 1, duplicates: 0, failed: 0 });
    expect(service.list().items).toEqual([expect.objectContaining({ rate: 41.5, origin: 'imported' })]);
  });

  it('import overwrites fetched, preloaded, and manual rows alike', async () => {
    const service = newRateService(
      () => SYNC_NOW,
      new FakeRatesClient((from, to) => (from === 'EUR' && to === 'USD' ? 7 : undefined)),
    );
    await service.syncAll();
    unwrap(service.create({ date: '2021-01-05', from_currency: 'USD', to_currency: 'UAH', rate: 41 }));
    service.seed([HEADER, ['2021-01-05', 'EUR', 'UAH', '45']]);
    const res = service.import([
      HEADER,
      ['2021-01-05', 'EUR', 'USD', '8'],
      ['2021-01-05', 'USD', 'UAH', '42'],
      ['2021-01-05', 'EUR', 'UAH', '46'],
    ]);
    expect(res).toMatchObject({ imported: 0, updated: 3 });
    const day = service.list({ date_from: '2021-01-05', date_to: '2021-01-05' }).items;
    expect(day.map((r) => [r.from_currency, r.to_currency, r.rate, r.origin])).toEqual([
      ['EUR', 'UAH', 46, 'imported'],
      ['EUR', 'USD', 8, 'imported'],
      ['USD', 'UAH', 42, 'imported'],
    ]);
  });

  it('import returns a row equal to the stored rate in duplicateRows, but not a row with a changed rate', () => {
    const service = newRateService();
    unwrap(service.create({ date: '2026-03-10', from_currency: 'USD', to_currency: 'UAH', rate: 41.5 }));
    unwrap(service.create({ date: '2026-03-10', from_currency: 'EUR', to_currency: 'UAH', rate: 45 }));
    const res = service.import([HEADER, ['2026-03-10', 'USD', 'UAH', '41.5'], ['2026-03-10', 'EUR', 'UAH', '46']]);
    expect(res).toMatchObject({ updated: 1, duplicates: 1 });
    expect(res.duplicateRows).toEqual([HEADER, ['2026-03-10', 'USD', 'UAH', '41.5']]);
  });

  it('import returns the later row of a date and pair repeated within the file in duplicateRows', () => {
    const service = newRateService();
    const res = service.import([
      HEADER,
      ['2026-03-10', 'USD', 'UAH', '41'],
      ['2026-03-10', 'EUR', 'UAH', '45'],
      ['2026-03-10', 'USD', 'UAH', '42'],
    ]);
    expect(res.duplicateRows).toEqual([HEADER, ['2026-03-10', 'USD', 'UAH', '42']]);
  });

  it('import keeps one row when a file repeats a date and pair', () => {
    const service = newRateService();
    const res = service.import([HEADER, ['2026-03-10', 'USD', 'UAH', '41'], ['2026-03-10', 'USD', 'UAH', '42']]);
    expect(res).toMatchObject({ imported: 1, duplicates: 1 });
    expect(service.list().total).toBe(1);
  });

  it('import updates a stored rate once when a file repeats its date and pair', () => {
    const service = newRateService();
    unwrap(service.create({ date: '2026-03-10', from_currency: 'USD', to_currency: 'UAH', rate: 41 }));
    const res = service.import([HEADER, ['2026-03-10', 'USD', 'UAH', '42'], ['2026-03-10', 'USD', 'UAH', '43']]);
    expect(res).toMatchObject({ imported: 0, updated: 1, duplicates: 1, failed: 0 });
    expect(service.list().total).toBe(1);
  });

  it('import ignores unknown columns, including origin', () => {
    const service = newRateService();
    const res = service.import([
      [...HEADER, 'origin', 'note'],
      ['2026-03-10', 'USD', 'UAH', '41', 'fetched', 'from my bank'],
    ]);
    expect(res).toMatchObject({ imported: 1, failed: 0 });
    expect(service.list().items[0].origin).toBe('imported');
  });

  it('import reports invalid rows in the error table with a reason', () => {
    const service = newRateService();
    const res = service.import([
      HEADER,
      ['10.03.2026', 'USD', 'UAH', '41'],
      ['2026-03-10', 'USD', 'UAH', 'abc'],
      ['2026-03-10', 'XYZ', 'UAH', '41'],
      ['2026-03-10', 'USD', 'USD', '1'],
      ['2026-03-10', 'EUR', 'UAH', '45'],
    ]);
    expect(res.failed).toBe(4);
    expect(res.imported).toBe(1);
    expect(res.failedRows).toEqual([
      [...HEADER, 'Error'],
      ['10.03.2026', 'USD', 'UAH', '41', 'Invalid date: 10.03.2026. Cannot recognize the date format'],
      ['2026-03-10', 'USD', 'UAH', 'abc', 'Invalid rate: abc. Cannot recognize the number format'],
      ['2026-03-10', 'XYZ', 'UAH', '41', 'Unsupported currency: XYZ'],
      ['2026-03-10', 'USD', 'USD', '1', 'Cannot convert USD to USD: currencies must differ'],
    ]);
  });
});

describe('RateService.export', () => {
  it('export returns the chosen columns for the selection', () => {
    const service = newRateService();
    service.import([HEADER, ['2026-03-10', 'USD', 'UAH', '41.5'], ['2026-03-11', 'EUR', 'UAH', '45']]);
    expect(
      unwrap(service.export({ from_currency: ['USD'] }, ['date', 'from_currency', 'to_currency', 'rate'])),
    ).toEqual([
      ['date', 'from_currency', 'to_currency', 'rate'],
      ['2026-03-10', 'USD', 'UAH', '41.5'],
    ]);
  });

  it('export writes the origin as Entered, Fetched, Imported, or Preloaded', async () => {
    const service = newRateService(() => SYNC_NOW);
    await service.syncAll();
    service.create({ date: '2020-12-01', from_currency: 'USD', to_currency: 'PLN', rate: 4 });
    service.import([HEADER, ['2020-12-02', 'USD', 'PLN', '4.1']]);
    service.seed([HEADER, ['2020-12-03', 'USD', 'PLN', '4.2']]);

    const [header, ...rows] = unwrap(service.export({}, ['date', 'origin']));

    expect(header).toEqual(['date', 'origin']);
    expect(new Set(rows.map(([, origin]) => origin))).toEqual(new Set(['Entered', 'Fetched', 'Imported', 'Preloaded']));
    expect(rows.filter(([date]) => date.startsWith('2020-12'))).toEqual([
      ['2020-12-03', 'Preloaded'],
      ['2020-12-02', 'Imported'],
      ['2020-12-01', 'Entered'],
    ]);
  });

  it('export with date, from_currency, to_currency, and rate imports back as is', () => {
    const source = newRateService();
    source.import([HEADER, ['2026-03-10', 'USD', 'UAH', '41.5'], ['2026-03-11', 'EUR', 'CZK', '24.123456']]);
    const table = unwrap(source.export({}, ['date', 'from_currency', 'to_currency', 'rate']));

    const target = newRateService();
    expect(target.import(table)).toMatchObject({ imported: 2, failed: 0 });
    expect(unwrap(target.export({}, ['date', 'from_currency', 'to_currency', 'rate']))).toEqual(table);
    expect(source.import(table)).toMatchObject({ imported: 0, updated: 0, duplicates: 2, failed: 0 });
  });

  it('export returns the rates with the given ids', () => {
    const service = newRateService();
    service.import([HEADER, ['2026-03-10', 'USD', 'UAH', '41.5'], ['2026-03-11', 'EUR', 'UAH', '45']]);
    const eur = service.list({ from_currency: ['EUR'] }).items.map((r) => r.id);
    expect(unwrap(service.export(eur, ['date', 'from_currency']))).toEqual([
      ['date', 'from_currency'],
      ['2026-03-11', 'EUR'],
    ]);
  });

  it('export of a filter leaves out the excluded ids', () => {
    const service = newRateService();
    service.import([
      HEADER,
      ['2026-03-10', 'USD', 'UAH', '41.5'],
      ['2026-03-11', 'USD', 'UAH', '41.6'],
      ['2026-03-11', 'EUR', 'UAH', '45'],
    ]);
    const skip = service.list({ date_from: '2026-03-11', from_currency: ['USD'] }).items[0].id;
    expect(unwrap(service.export({ to_currency: ['UAH'], excludeIds: [skip] }, ['date', 'from_currency']))).toEqual([
      ['date', 'from_currency'],
      ['2026-03-11', 'EUR'],
      ['2026-03-10', 'USD'],
    ]);
  });
});
