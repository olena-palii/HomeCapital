import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { CategoryService, InstitutionService, createServices } from '@services';
import { loadSeeds } from '@db/seed/seed';
import { memoryDb, DrizzleRepository, categories, institutions } from '@db';
import { unwrap } from '../helpers';
import { FakeRatesClient, NOW, newRateService } from '../rates/helpers';

function newCategories() {
  return new CategoryService(new DrizzleRepository(memoryDb(), categories));
}

function newInstitutions() {
  return new InstitutionService(new DrizzleRepository(memoryDb(), institutions));
}

function newCryptoCurrencies() {
  return createServices(memoryDb(), new FakeRatesClient(), () => NOW).cryptoCurrencies;
}

describe('ImportService.seed', () => {
  it('seed inserts rows with origin preloaded', () => {
    const service = newCategories();
    const res = service.seed([['name'], ['Groceries'], ['Bills']]);
    expect(res).toMatchObject({ imported: 2, failed: 0 });
    expect(service.list().items.map((c) => c.origin)).toEqual(['preloaded', 'preloaded']);
  });

  it('seed never overwrites existing rows', () => {
    const service = newCategories();
    unwrap(service.create({ name: 'Groceries', color: '#000000' }));
    const res = service.seed([
      ['name', 'color'],
      ['Groceries', '#ffffff'],
    ]);
    expect(res).toMatchObject({ imported: 0, updated: 0, duplicates: 1 });
    expect(service.list().items).toEqual([expect.objectContaining({ color: '#000000', origin: 'manual' })]);

    const rates = newRateService();
    unwrap(rates.create({ date: '2026-03-10', from_currency: 'USD', to_currency: 'UAH', rate: 41 }));
    rates.seed([
      ['date', 'from_currency', 'to_currency', 'rate'],
      ['2026-03-10', 'USD', 'UAH', '99'],
    ]);
    expect(rates.list().items).toEqual([expect.objectContaining({ rate: 41, origin: 'manual' })]);
  });
});

describe('loadSeeds', () => {
  it('loads the seed categories and rates into the services of createServices', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-seed-'));
    fs.writeFileSync(path.join(dir, 'categories.csv'), 'name\nGroceries\n');
    fs.writeFileSync(path.join(dir, 'rates.csv'), 'date,from_currency,to_currency,rate\n2025-12-31,USD,UAH,42.3\n');
    const services = createServices(memoryDb(), new FakeRatesClient(), () => NOW);
    loadSeeds(services, dir);
    expect(services.categories.list().items.map((c) => c.name)).toEqual(['Groceries']);
    expect(services.rates.list().total).toBe(1);
  });

  it('gives every category of the seed a color of its own, so no two look alike in a chart', () => {
    const services = createServices(memoryDb(), new FakeRatesClient(), () => NOW);
    loadSeeds(services, path.join(process.cwd(), 'electron/db/seed'));
    const colors = services.categories.list({ size: 100 }).items.map((c) => c.color);

    expect(colors.length).toBeGreaterThan(10);
    expect(new Set(colors).size).toBe(colors.length);
  });

  it('a new database has the crypto currencies BTC, ETH, USDT, and USDC from the seed', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-seed-'));
    fs.copyFileSync('electron/db/seed/crypto-currencies.csv', path.join(dir, 'crypto-currencies.csv'));
    const services = createServices(memoryDb(), new FakeRatesClient(), () => NOW);
    loadSeeds(services, dir);
    expect(services.cryptoCurrencies.list().items.map(({ code, name, origin }) => ({ code, name, origin }))).toEqual([
      { code: 'BTC', name: 'Bitcoin', origin: 'preloaded' },
      { code: 'ETH', name: 'Ethereum', origin: 'preloaded' },
      { code: 'USDC', name: 'USD Coin', origin: 'preloaded' },
      { code: 'USDT', name: 'Tether', origin: 'preloaded' },
    ]);
  });

  it('a new database has the broker IBKR "Interactive Brokers" from the seed', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-seed-'));
    fs.copyFileSync('electron/db/seed/institutions.csv', path.join(dir, 'institutions.csv'));
    const services = createServices(memoryDb(), new FakeRatesClient(), () => NOW);
    loadSeeds(services, dir);
    expect(
      services.institutions.list().items.map(({ code, name, kind, origin }) => ({ code, name, kind, origin })),
    ).toEqual([{ code: 'IBKR', name: 'Interactive Brokers', kind: 'broker', origin: 'preloaded' }]);
  });

  it('the seed has no Taxes and no Commissions category', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-seed-'));
    fs.copyFileSync('electron/db/seed/categories.csv', path.join(dir, 'categories.csv'));
    const services = createServices(memoryDb(), new FakeRatesClient(), () => NOW);
    loadSeeds(services, dir);
    const names = services.categories.choices().map((category) => category.name);
    expect(names).toContain('Groceries');
    expect(names.filter((name) => name === 'Taxes' || name === 'Commissions')).toEqual([]);
  });

  it('the seed gives a new database the rule Zero amount: amount equals 0, Ignore, Sure, priority 100', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-seed-'));
    fs.copyFileSync('electron/db/seed/rules.json', path.join(dir, 'rules.json'));
    const services = createServices(memoryDb(), new FakeRatesClient(), () => NOW);
    loadSeeds(services, dir);
    expect(
      services.rules
        .list({ kind: ['custom'] })
        .items.map(({ name, enabled, conditions, results, level, priority, origin }) => ({
          name,
          enabled,
          conditions,
          results: results.map(({ action, table }) => ({ action, table })),
          level,
          priority,
          origin,
        })),
    ).toEqual([
      {
        name: 'Zero amount',
        enabled: true,
        conditions: [{ field: 'amount', operator: 'equals', values: [0] }],
        results: [{ action: 'ignore', table: null }],
        level: 'sure',
        priority: 100,
        origin: 'preloaded',
      },
    ]);
  });

  it('skips a failed seed and continues with the next file', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-seed-'));
    fs.writeFileSync(path.join(dir, 'rates.csv'), 'date,from_currency,to_currency,rate\n2025-12-31,USD,UAH,42.3\n');
    const rates = newRateService();
    const results = loadSeeds(
      {
        categories: newCategories(),
        institutions: newInstitutions(),
        cryptoCurrencies: newCryptoCurrencies(),
        rates,
        rules: createServices(memoryDb(), new FakeRatesClient(), () => NOW).rules,
      },
      dir,
    );
    expect(results.categories).toBeUndefined();
    expect(results.rates).toMatchObject({ imported: 1 });
  });
});

describe('Seeding scope', () => {
  it('memoryDb stays empty without loadSeeds', () => {
    expect(newCategories().list().total).toBe(0);
    expect(newRateService().list().total).toBe(0);
  });
});
