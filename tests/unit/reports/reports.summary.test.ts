import { describe, it, expect } from 'vitest';
import { newReportServices, categoryId, spend, rate, unwrap } from './helpers';
import type { ExpenseServices } from './helpers';
import { UNKNOWN_CATEGORY_ID } from '@services';

const YEAR = { currency: 'UAH', from: '2026-01-01', to: '2026-12-31' };

function summary(services: ExpenseServices, options: Partial<typeof YEAR> = {}) {
  return unwrap(services.reports.summary({ ...YEAR, ...options }));
}

function categoryTotalsByName(services: ExpenseServices, options: Partial<typeof YEAR> = {}) {
  return Object.fromEntries(summary(services, options).rows.map((r) => [r.category, r.total]));
}

describe('ExpenseReportService.summary', () => {
  it('returns one category row with its total in UAH for a period with one converted expense', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    spend(services, food, '2026-03-10', 80);
    expect(summary(services).rows).toEqual([
      expect.objectContaining({ category_id: food, category: 'Food', total: 80 }),
    ]);
  });

  it('has an Unknown row counted in totals and shares when its total is not 0', () => {
    const services = newReportServices();
    spend(services, categoryId(services, 'Food'), '2026-03-10', 75);
    spend(services, UNKNOWN_CATEGORY_ID, '2026-03-10', 25);
    const report = summary(services);
    expect(report.rows.find((r) => r.category_id === UNKNOWN_CATEGORY_ID)).toMatchObject({
      category: 'Unknown',
      total: 25,
      total_percent: 25,
    });
    expect(report.totals.total).toBe(100);
  });

  it('has no Unknown row when its expenses in the period are 0, while another category keeps its 0 row', () => {
    const services = newReportServices();
    spend(services, categoryId(services, 'Food'), '2026-03-10', 0);
    spend(services, UNKNOWN_CATEGORY_ID, '2026-03-10', 0);
    expect(categoryTotalsByName(services)).toEqual({ Food: 0 });
  });

  it('rows carry their category color, and the Total row a null color', () => {
    const services = newReportServices();
    const food = unwrap(services.categories.create({ name: 'Food', color: '#16a34a' })).id;
    spend(services, food, '2026-03-10', 80);
    const report = summary(services);
    expect(report.rows[0]).toMatchObject({ category: 'Food', color: '#16a34a' });
    expect(report.totals.color).toBeNull();
  });

  it('sums only expenses inside the inclusive date range', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    spend(services, food, '2024-12-31', 1);
    spend(services, food, '2025-01-01', 10);
    spend(services, food, '2025-12-31', 100);
    spend(services, food, '2026-01-01', 1000);
    expect(categoryTotalsByName(services, { from: '2025-01-01', to: '2025-12-31' })).toEqual({ Food: 110 });
  });

  it('sums only amounts converted into the chosen currency, whatever the original currency', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    rate(services, '2026-03-10', 'EUR', 'UAH', 45);
    spend(services, food, '2026-03-10', 10, { original_currency: 'EUR' });
    spend(services, food, '2026-03-10', 50);
    expect(categoryTotalsByName(services)).toEqual({ Food: 500 });
  });

  it('leaves out expenses without a converted amount', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    spend(services, food, '2026-03-10', 10, { original_currency: 'EUR' });
    spend(services, food, '2026-03-10', 50);
    expect(categoryTotalsByName(services)).toEqual({ Food: 50 });
  });

  it('leaves out a category whose expenses in the period are all unconverted', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    const travel = categoryId(services, 'Travel');
    spend(services, food, '2026-03-10', 50);
    spend(services, travel, '2026-03-10', 10, { original_currency: 'EUR' });
    expect(categoryTotalsByName(services)).toEqual({ Food: 50 });
  });

  it('splits each category into mandatory, non-mandatory, regular, and non-regular amounts', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    spend(services, food, '2026-03-10', 1, { mandatory: true, regular: true });
    spend(services, food, '2026-03-10', 10, { mandatory: true, regular: false });
    spend(services, food, '2026-03-10', 100, { mandatory: false, regular: true });
    spend(services, food, '2026-03-10', 1000, { mandatory: false, regular: false });
    expect(summary(services).rows[0]).toMatchObject({
      total: 1111,
      mandatory: 11,
      non_mandatory: 1100,
      regular: 101,
      non_regular: 1010,
    });
  });

  it('returns every percentage as a share of the grand total', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    const rent = categoryId(services, 'Rent');
    spend(services, food, '2026-03-10', 150, { mandatory: true, regular: false });
    spend(services, food, '2026-03-10', 50, { mandatory: false, regular: true });
    spend(services, rent, '2026-03-10', 800, { mandatory: true, regular: true });
    const row = summary(services).rows.find((r) => r.category === 'Food');
    expect(row).toMatchObject({
      total_percent: 20,
      mandatory_percent: 15,
      non_mandatory_percent: 5,
      regular_percent: 5,
      non_regular_percent: 15,
    });
  });

  it('totals row has category Total, category_id null, and total_percent 100', () => {
    const services = newReportServices();
    spend(services, categoryId(services, 'Food'), '2026-03-10', 200, { mandatory: true, regular: false });
    spend(services, categoryId(services, 'Rent'), '2026-03-10', 800, { mandatory: false, regular: true });
    expect(summary(services).totals).toEqual({
      category_id: null,
      category: 'Total',
      color: null,
      count: 2,
      subscription_count: 0,
      total: 1000,
      total_percent: 100,
      mandatory: 200,
      mandatory_percent: 20,
      mandatory_of_category: 20,
      non_mandatory: 800,
      non_mandatory_percent: 80,
      non_mandatory_of_category: 80,
      regular: 800,
      regular_percent: 80,
      regular_of_category: 80,
      non_regular: 200,
      non_regular_percent: 20,
      non_regular_of_category: 20,
      subscription: 0,
      subscription_percent: 0,
      subscription_of_category: 0,
      non_subscription: 1000,
      non_subscription_percent: 100,
      non_subscription_of_category: 100,
      mandatory_regular: 0,
      mandatory_non_regular: 200,
      non_mandatory_regular: 800,
      non_mandatory_non_regular: 0,
    });
  });

  it('tracks converted expense count, *_of_category, and all 4 quadrant amounts per row', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    const rent = categoryId(services, 'Rent');
    spend(services, food, '2026-03-10', 100, { mandatory: true, regular: true });
    spend(services, food, '2026-03-11', 300, { mandatory: true, regular: false });
    spend(services, food, '2026-03-12', 50, { original_currency: 'CZK' });
    spend(services, rent, '2026-03-10', 600, { mandatory: false, regular: true });
    const row = summary(services).rows.find((r) => r.category === 'Food');
    expect(row).toMatchObject({
      count: 2,
      total: 400,
      total_percent: 40,
      mandatory_of_category: 100,
      non_mandatory_of_category: 0,
      regular_of_category: 25,
      non_regular_of_category: 75,
      mandatory_regular: 100,
      mandatory_non_regular: 300,
      non_mandatory_regular: 0,
      non_mandatory_non_regular: 0,
    });
  });

  it('sorts rows by total descending, then by category name', () => {
    const services = newReportServices();
    spend(services, categoryId(services, 'Books'), '2026-03-10', 10);
    spend(services, categoryId(services, 'Rent'), '2026-03-10', 800);
    spend(services, categoryId(services, 'Taxi'), '2026-03-10', 50);
    spend(services, categoryId(services, 'Cafe'), '2026-03-10', 50);
    expect(summary(services).rows.map((r) => r.category)).toEqual(['Rent', 'Cafe', 'Taxi', 'Books']);
  });

  it('returns the category name and id on every row', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    const rent = categoryId(services, 'Rent');
    spend(services, food, '2026-03-10', 10);
    spend(services, rent, '2026-03-10', 20);
    expect(summary(services).rows.map((r) => [r.category_id, r.category])).toEqual([
      [rent, 'Rent'],
      [food, 'Food'],
    ]);
  });
});

describe('ExpenseReportService.summary donut slices', () => {
  it('with up to 10 categories makes every category with spending a slice, largest first', () => {
    const services = newReportServices();
    const food = unwrap(services.categories.create({ name: 'Food', color: '#16a34a' })).id;
    const rent = unwrap(services.categories.create({ name: 'Rent', color: '#dc2626' })).id;
    spend(services, food, '2026-03-10', 250);
    spend(services, rent, '2026-03-10', 750);
    expect(summary(services).slices).toEqual([
      { category_id: rent, category: 'Rent', color: '#dc2626', total: 750, total_percent: 75 },
      { category_id: food, category: 'Food', color: '#16a34a', total: 250, total_percent: 25 },
    ]);
  });

  it('with more than 10 categories makes the 9 largest slices and the rest one Other slice', () => {
    const services = newReportServices();
    const totalOf11CategoriesSpending110Down10 = 660;
    for (let i = 11; i >= 1; i--) spend(services, categoryId(services, `Cat ${i}`), '2026-03-10', i * 10);
    const slices = summary(services).slices;
    expect(slices.map((s) => s.category)).toEqual([...Array.from({ length: 9 }, (_, i) => `Cat ${11 - i}`), 'Other']);
    expect(slices[9]).toEqual({
      category_id: null,
      category: 'Other',
      color: null,
      total: 30,
      total_percent: (30 / totalOf11CategoriesSpending110Down10) * 100,
    });
  });

  it('with exactly 10 categories makes every category a slice', () => {
    const services = newReportServices();
    for (let i = 10; i >= 1; i--) spend(services, categoryId(services, `Cat ${i}`), '2026-03-10', i * 10);
    expect(summary(services).slices.map((s) => s.category)).not.toContain('Other');
    expect(summary(services).slices).toHaveLength(10);
  });

  it('leaves out a category whose total is 0, and a period without spending has no slices', () => {
    const services = newReportServices();
    spend(services, categoryId(services, 'Food'), '2026-03-10', 50);
    spend(services, categoryId(services, 'Gifts'), '2026-03-10', 0);
    expect(summary(services).slices.map((s) => s.category)).toEqual(['Food']);
    expect(summary(services, { from: '2020-01-01', to: '2020-12-31' }).slices).toEqual([]);
  });

  it('monthlySummary returns no slices', () => {
    const services = newReportServices();
    spend(services, categoryId(services, 'Food'), '2026-03-10', 50);
    expect(unwrap(services.reports.monthlySummary(YEAR))).not.toHaveProperty('slices');
  });

  it('returns empty other_categories when <= 10 categories, and folded tail largest first when > 10', () => {
    const services = newReportServices();
    for (let i = 11; i >= 1; i--) spend(services, categoryId(services, `Cat ${i}`), '2026-03-10', i * 10);
    const report = summary(services);
    expect(report.other_categories.map((c) => [c.category, c.total])).toEqual([
      ['Cat 2', 20],
      ['Cat 1', 10],
    ]);

    const ten = newReportServices();
    for (let i = 10; i >= 1; i--) spend(ten, categoryId(ten, `Cat ${i}`), '2026-03-10', i * 10);
    expect(summary(ten).other_categories).toEqual([]);
  });
});

describe('ExpenseReportService.summary metadata, quadrants, FX, and YoY', () => {
  it('returns whole_months, is_partial, annualized_total, previous_year_total, and yoy_percent for a partial year', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    spend(services, food, '2025-04-10', 1000);
    spend(services, food, '2026-02-10', 900);
    spend(services, food, '2026-10-05', 5000);
    const report = summary(services, { from: '2026-01-01', to: '2026-10-14' });
    expect(report.whole_months).toEqual({ from: '2026-01-01', to: '2026-09-30', months: 9 });
    expect(report.is_partial).toBe(true);
    expect(report.annualized_total).toBe(1200);
    expect(report.previous_year_total).toBe(1000);
    expect(report.yoy_percent).toBe(20);
  });

  it('returns is_partial false, annualized_total null, and null previous_year_total/yoy_percent when no prior year spend', () => {
    const services = newReportServices();
    spend(services, categoryId(services, 'Food'), '2026-05-10', 600);
    const report = summary(services);
    expect(report.is_partial).toBe(false);
    expect(report.annualized_total).toBeNull();
    expect(report.previous_year_total).toBeNull();
    expect(report.yoy_percent).toBeNull();
  });

  it('summarizes unconverted expenses and rate_matches across all expenses in the period', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    rate(services, '2026-03-01', 'EUR', 'UAH', 45);
    spend(services, food, '2026-03-01', 100);
    spend(services, food, '2026-03-01', 10, { original_currency: 'EUR' });
    spend(services, food, '2026-03-05', 10, { original_currency: 'EUR' });
    spend(services, food, '2026-03-10', 10, { original_currency: 'USD' });
    spend(services, food, '2026-03-11', 20, { original_currency: 'CZK' });
    spend(services, food, '2026-03-12', 30, { original_currency: 'CZK' });
    const report = summary(services);
    expect(report.unconverted).toEqual({ count: 3, currencies: ['CZK', 'USD'] });
    expect(report.rate_matches).toEqual({
      exact: 2,
      nearest: 1,
      cross: 0,
      missing: 3,
      exact_percent: (2 / 6) * 100,
    });
  });

  it('computes 4 quadrants with whole-month averages and top 3 categories each', () => {
    const services = newReportServices();
    const rent = unwrap(services.categories.create({ name: 'Rent', color: '#111111' })).id;
    const food = unwrap(services.categories.create({ name: 'Food', color: '#222222' })).id;
    const utilities = unwrap(services.categories.create({ name: 'Utilities', color: '#333333' })).id;
    const health = unwrap(services.categories.create({ name: 'Health', color: '#444444' })).id;
    spend(services, rent, '2026-02-01', 450, { mandatory: true, regular: true });
    spend(services, utilities, '2026-02-02', 270, { mandatory: true, regular: true });
    spend(services, food, '2026-02-03', 180, { mandatory: true, regular: true });
    spend(services, health, '2026-02-04', 90, { mandatory: true, regular: true });
    const partialMonthOctoberOutsideMonthlyAverage = '2026-10-05';
    spend(services, health, partialMonthOctoberOutsideMonthlyAverage, 10, { mandatory: true, regular: false });
    const report = summary(services, { from: '2026-01-01', to: '2026-10-14' });
    expect(report.quadrants.map((q) => q.key)).toEqual([
      'fixed_essentials',
      'irregular_essentials',
      'recurring_lifestyle',
      'one_off_discretionary',
    ]);
    expect(report.quadrants[0]).toEqual({
      key: 'fixed_essentials',
      mandatory: true,
      regular: true,
      total: 990,
      share: 99,
      monthly_average: 110,
      subscription: 0,
      subscription_share: 0,
      top_categories: [
        { category_id: rent, category: 'Rent', color: '#111111', amount: 450 },
        { category_id: utilities, category: 'Utilities', color: '#333333', amount: 270 },
        { category_id: food, category: 'Food', color: '#222222', amount: 180 },
      ],
    });
    expect(report.quadrants[1]).toEqual({
      key: 'irregular_essentials',
      mandatory: true,
      regular: false,
      total: 10,
      share: 1,
      monthly_average: 0,
      subscription: 0,
      subscription_share: 0,
      top_categories: [{ category_id: health, category: 'Health', color: '#444444', amount: 10 }],
    });
    expect(report.quadrants[2]).toMatchObject({ total: 0, share: 0, monthly_average: 0, top_categories: [] });
  });

  it('computes subscription totals, monthly floor, mandatory split, and quadrant subscription share', () => {
    const services = newReportServices();
    const software = categoryId(services, 'Software');
    const media = categoryId(services, 'Media');
    spend(services, software, '2026-02-01', 200, { mandatory: true, regular: true, subscription: true });
    spend(services, media, '2026-03-01', 100, { mandatory: false, regular: true, subscription: true });
    spend(services, media, '2026-04-01', 700, { mandatory: false, regular: false, subscription: false });

    const report = summary(services, { from: '2026-01-01', to: '2026-12-31' });
    expect(report.subscriptions).toEqual({
      total: 300,
      share: 30,
      count: 2,
      monthly_average: 25,
      annualized_total: null,
      mandatory: 200,
      non_mandatory: 100,
      mandatory_percent: (200 / 300) * 100,
    });
    expect(report.quadrants[0]).toMatchObject({ key: 'fixed_essentials', subscription: 200, subscription_share: 100 });
    expect(report.quadrants[2]).toMatchObject({
      key: 'recurring_lifestyle',
      subscription: 100,
      subscription_share: 100,
    });
  });

  it('sums a refund in the period of its own date; a category below zero has its total and no share, and is no slice', () => {
    const services = newReportServices();
    const [food, transport, clothing] = ['Food', 'Transport', 'Clothing'].map((name) => categoryId(services, name));
    spend(services, clothing, '2025-12-20', 100);
    spend(services, clothing, '2026-01-12', -100);
    spend(services, food, '2026-01-10', 300);
    spend(services, transport, '2026-01-11', 100);

    const report = summary(services);

    expect(report.rows.map((row) => [row.category, row.total, row.total_percent])).toEqual([
      ['Food', 300, 75],
      ['Transport', 100, 25],
      ['Clothing', -100, null],
    ]);
    expect(report.totals).toMatchObject({ total: 300, total_percent: 100 });
    expect(report.slices.map((slice) => [slice.category, slice.total_percent])).toEqual([
      ['Food', 75],
      ['Transport', 25],
    ]);
    const overBothYears = { from: '2025-01-01' };
    const purchaseAndItsRefund = 0;
    expect(categoryTotalsByName(services, overBothYears).Clothing).toBe(purchaseAndItsRefund);
  });

  it('the pairs, the quadrants, and the pairs inside a category give no share to a part below zero', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    spend(services, food, '2026-01-10', 500, { mandatory: true, regular: true, subscription: true });
    spend(services, food, '2026-01-11', -100, { mandatory: false, regular: false, subscription: false });

    const report = summary(services);

    expect(report.totals).toMatchObject({
      total: 400,
      mandatory: 500,
      mandatory_percent: 100,
      non_mandatory: -100,
      non_mandatory_percent: null,
      regular_percent: 100,
      non_regular_percent: null,
      subscription_percent: 100,
      non_subscription_percent: null,
    });
    expect(report.rows[0]).toMatchObject({
      total_percent: 100,
      mandatory_of_category: 100,
      non_mandatory_of_category: null,
      regular_of_category: 100,
      non_regular_of_category: null,
      subscription_of_category: 100,
      non_subscription_of_category: null,
    });
    const quadrants = Object.fromEntries(report.quadrants.map((quadrant) => [quadrant.key, quadrant]));
    expect(quadrants.fixed_essentials).toMatchObject({ total: 500, share: 100, subscription_share: 100 });
    expect(quadrants.one_off_discretionary).toMatchObject({ total: -100, share: null });
    expect(report.subscriptions).toMatchObject({ total: 500, share: 100, mandatory_percent: 100 });
  });

  it('the Total row has no share when the period adds up to less than nothing, and a share of 0 when it adds up to nothing', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    spend(services, food, '2026-01-10', 100);
    spend(services, food, '2026-01-11', -300);
    expect(summary(services).totals).toMatchObject({ total: -200, total_percent: null });

    spend(services, food, '2026-01-12', 200);
    expect(summary(services).totals).toMatchObject({ total: 0, total_percent: 0 });
  });
});
