import { describe, it, expect } from 'vitest';
import { createServices } from '@services';
import { memoryDb } from '@db';
import { FakeRatesClient } from '../rates/helpers';

const ALL = Number.MAX_SAFE_INTEGER;

function newServices() {
  return createServices(memoryDb(), new FakeRatesClient());
}

describe('CatalogService — countries and brokers', () => {
  it('lists countries A→Z by code', () => {
    const codes = newServices()
      .countries.list({ size: ALL })
      .items.map((c) => c.code);
    expect(codes).toEqual(expect.arrayContaining(['DE', 'UA', 'US']));
    expect(codes).toEqual([...codes].sort());
  });

  it('searches countries by code and by name, ignoring case', () => {
    const { countries } = newServices();
    expect(countries.list({ search: 'ua', size: ALL }).items.map((c) => c.code)).toContain('UA');
    expect(countries.list({ search: 'ukrA', size: ALL }).items.map((c) => c.name)).toEqual(['Ukraine']);
  });

  it('codes returns every code', () => {
    const { countries } = newServices();
    expect(countries.codes()).toEqual(countries.list({ size: ALL }).items.map((c) => c.code));
  });

  it('a listed row is the catalog row itself, without labels', () => {
    const [row] = newServices().brokers.list({ size: ALL }).items;
    // A typed row: no index signature, so an unknown key does not compile.
    const keys: (keyof typeof row)[] = ['id', 'code', 'name', 'origin', 'created_at', 'updated_at'];
    expect(Object.keys(row).sort()).toEqual([...keys].sort());
  });

  it('lists the broker IBKR', () => {
    expect(
      newServices()
        .brokers.list({ size: ALL })
        .items.map(({ code, name }) => ({ code, name })),
    ).toEqual([{ code: 'IBKR', name: 'Interactive Brokers' }]);
  });
});
