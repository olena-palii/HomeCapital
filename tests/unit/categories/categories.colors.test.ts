import { describe, it, expect } from 'vitest';
import { createServices } from '@services';
import { memoryDb } from '@db';
import { FakeRatesClient, NOW } from '../rates/helpers';
import { unwrap } from '../helpers';

function newServices() {
  return createServices(memoryDb(), new FakeRatesClient(() => undefined), () => NOW);
}

/** Hue in degrees and saturation 0-1 of a `#rrggbb` color. */
function hueAndSaturation(hex: string): { hue: number; saturation: number } {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const lightness = (max + min) / 2;
  const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1));
  let hue = 0;
  if (delta > 0) {
    if (max === r) hue = 60 * (((g - b) / delta) % 6);
    else if (max === g) hue = 60 * ((b - r) / delta + 2);
    else hue = 60 * ((r - g) / delta + 4);
  }
  return { hue: (hue + 360) % 360, saturation };
}

/** Distance of two hues around the color wheel, 0-180. */
const hueDistance = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

describe('CategoryService — colors of imported categories', () => {
  it('a category imported without a color gets a new saturated color far from every other one', () => {
    const { categories } = newServices();
    for (const [name, color] of [
      ['Red', '#ff0000'],
      ['Green', '#00ff00'],
      ['Blue', '#0000ff'],
    ])
      unwrap(categories.create({ name, color }));

    categories.import([['name'], ['Gifts'], ['Pets'], ['Travel']]);

    const all = categories.list({ size: 100 }).items.map((c) => c.color);
    expect(new Set(all).size).toBe(6);
    const added = categories
      .list({ size: 100 })
      .items.filter((c) => ['Gifts', 'Pets', 'Travel'].includes(c.name))
      .map((c) => c.color);
    for (const color of added) {
      expect(color).toMatch(/^#[0-9a-f]{6}$/);
      const { hue, saturation } = hueAndSaturation(color);
      // Not grey.
      expect(saturation).toBeGreaterThanOrEqual(0.5);
      for (const other of all.filter((c) => c !== color))
        expect(hueDistance(hue, hueAndSaturation(other).hue)).toBeGreaterThanOrEqual(30);
    }
  });

  it('a color given in the file is kept, and a category added by hand keeps the default color', () => {
    const { categories } = newServices();
    categories.import([
      ['name', 'color'],
      ['Gifts', '#123456'],
    ]);
    unwrap(categories.create({ name: 'Rent' }));
    const byName = Object.fromEntries(categories.list().items.map((c) => [c.name, c.color]));
    expect(byName).toEqual({ Gifts: '#123456', Rent: '#2563eb' });
  });

  it('a category an expense import creates gets a new saturated color', () => {
    const services = newServices();
    unwrap(services.categories.create({ name: 'Food', color: '#2563eb' }));
    services.expenses.import([
      ['date', 'original_amount', 'original_currency', 'category'],
      ['2026-03-01', '5', 'EUR', 'Gym'],
    ]);
    const gym = services.categories.list().items.find((c) => c.name === 'Gym');
    expect(gym?.color).not.toBe('#2563eb');
    expect(hueAndSaturation(gym!.color).saturation).toBeGreaterThanOrEqual(0.5);
    expect(hueDistance(hueAndSaturation(gym!.color).hue, hueAndSaturation('#2563eb').hue)).toBeGreaterThanOrEqual(30);
  });

  it('an income category an income import creates gets a new saturated color', () => {
    const services = newServices();
    services.incomes.import([
      ['date', 'original_amount', 'original_currency', 'category'],
      ['2026-03-01', '5', 'EUR', 'Salary'],
    ]);
    const salary = services.incomeCategories.list().items.find((c) => c.name === 'Salary');
    expect(salary?.color).not.toBe('#2563eb');
    expect(hueAndSaturation(salary!.color).saturation).toBeGreaterThanOrEqual(0.5);
  });
});

describe('randomColor', () => {
  it('gives a saturated color far from the colors of the categories, and not the same one every time', () => {
    const { categories, incomeCategories } = newServices();
    for (const [name, color] of [
      ['Red', '#ff0000'],
      ['Green', '#00ff00'],
      ['Blue', '#0000ff'],
    ])
      unwrap(categories.create({ name, color }));

    const picked = Array.from({ length: 20 }, () => categories.randomColor());
    for (const color of picked) {
      expect(color).toMatch(/^#[0-9a-f]{6}$/);
      const { hue, saturation } = hueAndSaturation(color);
      expect(saturation).toBeGreaterThanOrEqual(0.5);
      for (const other of ['#ff0000', '#00ff00', '#0000ff'])
        expect(hueDistance(hue, hueAndSaturation(other).hue)).toBeGreaterThanOrEqual(30);
    }
    expect(new Set(picked).size).toBeGreaterThan(1);
    expect(incomeCategories.randomColor()).toMatch(/^#[0-9a-f]{6}$/);
  });
});
