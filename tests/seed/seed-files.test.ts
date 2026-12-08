import { describe, it, expect } from 'vitest';
import { CategoryService, InstitutionService, createServices } from '@services';
import { loadSeeds } from '@db/seed/seed';
import { memoryDb, DrizzleRepository, categories, institutions } from '@db';
import { FakeRatesClient, NOW, newRateService } from '../unit/rates/helpers';

/**
 * Loads the real seed files (about 22k rates), so these tests take seconds and run with `npm run test:seed`.
 */

const SEED_DIR = 'electron/db/seed';

function newCategories() {
  return new CategoryService(new DrizzleRepository(memoryDb(), categories));
}

function newInstitutions() {
  return new InstitutionService(new DrizzleRepository(memoryDb(), institutions));
}

function newCryptoCurrencies() {
  return createServices(memoryDb(), new FakeRatesClient(), () => NOW).cryptoCurrencies;
}

function newRules() {
  return createServices(memoryDb(), new FakeRatesClient(), () => NOW).rules;
}

describe('seedNewDatabase with the real seed files', () => {
  it('seedNewDatabase loads the categories.csv', () => {
    const cats = newCategories();
    const rates = newRateService();
    const results = loadSeeds(
      {
        categories: cats,
        institutions: newInstitutions(),
        cryptoCurrencies: newCryptoCurrencies(),
        rates,
        rules: newRules(),
      },
      SEED_DIR,
    );
    expect(results.categories).toMatchObject({ imported: 18, failed: 0 });
    const byName = Object.fromEntries(cats.list({ size: 100 }).items.map((c) => [c.name, c]));
    expect(Object.keys(byName)).toHaveLength(18);
    expect(byName['Groceries']).not.toHaveProperty('type');
    expect(byName['Groceries']).toMatchObject({
      mandatory: true,
      regular: true,
      color: '#6fd2cf',
      origin: 'preloaded',
    });
    // Taxes and commissions have tables of their own.
    expect([byName['Taxes'], byName['Commissions']]).toEqual([undefined, undefined]);
    expect(byName['Transportation']).toMatchObject({ mandatory: true, regular: false, color: '#557dff' });
    expect(byName['Dining Out']).toMatchObject({ mandatory: false, regular: false, color: '#ffa81b' });
  });

  it('seedNewDatabase gives every category of categories.csv an icon of its own', () => {
    const cats = newCategories();
    loadSeeds(
      {
        categories: cats,
        institutions: newInstitutions(),
        cryptoCurrencies: newCryptoCurrencies(),
        rates: newRateService(),
        rules: newRules(),
      },
      SEED_DIR,
    );
    const icons = Object.fromEntries(cats.list({ size: 100 }).items.map((c) => [c.name, c.icon]));
    expect(icons['Groceries']).toBe('shopping-cart');
    expect(Object.values(icons)).not.toContain('tag');
  });

  it('seedNewDatabase loads the rates.csv', () => {
    const rates = newRateService(() => new Date(2026, 0, 1, 12, 0, 0));
    const results = loadSeeds(
      {
        categories: newCategories(),
        institutions: newInstitutions(),
        cryptoCurrencies: newCryptoCurrencies(),
        rates,
        rules: newRules(),
      },
      SEED_DIR,
    );
    expect(results.rates).toMatchObject({ failed: 0 });
    // Yesterday is 2025-12-31: the seed covers every default pair up to then.
    expect(rates.syncStatus().currencies.slice(0, 4)).toEqual(
      ['EUR', 'USD', 'UAH', 'CZK'].map((code) => ({ code, status: 'synced', syncing: false, noRates: false })),
    );
  });
});
