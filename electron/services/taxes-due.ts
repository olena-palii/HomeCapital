import type { ReadRepository } from '@db';
import { localDate, percentage, shareOf, summarizeRateQuality, yearBounds } from './core';
import type { UnconvertedSummary } from './core';
import type { FeeService } from './fees';
import type { IncomeCategoryService } from './income-categories';
import type { IncomeListRow } from './incomes';
import type { TaxListRow } from './taxes';

/** The taxes due of one income category in a tax year. */
export type TaxesDueCategory = {
  category_id: number;
  category: string;
  color: string | null;
  gross: number;
  tax_rate: number;
  expected: number;
  paid: number;
  due: number;
  /** The share of `due` among the categories with positive due; 0 when nothing is due. */
  due_percent: number | null;
};

/** The taxes due of a tax year: what its incomes are expected to pay, less the taxes paid for them. */
export type TaxesDueSummary = {
  tax_year: number;
  /** Whether the year is settled: from May 1 of the year after it nothing is due. */
  settled: boolean;
  gross: number;
  /** Weighted expected tax rate (`expected` / `gross` * 100); `null` when `gross` is not above 0. */
  expected_rate: number | null;
  expected: number;
  paid: number;
  due: number;
  by_category: TaxesDueCategory[];
  /** Of the incomes of the taxed categories, their External charges and linked taxes, and the direct taxes. */
  unconverted: UnconvertedSummary;
};

/** What a category is expected to pay and what its linked taxes paid of it. */
type CategoryTaxes = { gross: number; tax_rate: number; expected: number; linked: number };

/**
 * The taxes due of a tax year, shared by the reports: the expected taxes of the gross incomes by category, less the
 * taxes linked to them and the direct taxes of the year. Reads only; the caller checks the report currency.
 */
export class TaxesDueService {
  constructor(
    private readonly incomes: ReadRepository<IncomeListRow>,
    private readonly taxes: ReadRepository<TaxListRow>,
    private readonly incomeCategories: IncomeCategoryService,
    private readonly fees: FeeService,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /**
   * The taxes due of a tax year.
   * - A category counts when its tax rate for the year is above 0, by the rule of `IncomeCategoryService.taxRates`.
   * - The gross of an income is its converted amount plus its External charges; its expected taxes are its gross
   *   times the rate of its category. The incomes are those dated in the calendar year, refunds with their sign.
   * - The taxes linked to an income count up to its expected taxes; the rest is lost. No tax above 0 counts against
   *   a refund income, and a tax return lowers what was paid. What counts for a category is never below 0 and never
   *   above its expected taxes.
   * - The direct taxes of the tax year are shared among the categories by what is left of each, no more than what is
   *   left; the rest does not count.
   * - What is due is the expected taxes less what was paid; nothing from May 1 of the year after the tax year.
   * @param taxYear - the tax year.
   * @param currency - a default currency the caller has checked.
   * @returns the totals, the categories by expected taxes (largest first, then by name), and what has no rate.
   */
  forTaxYear(taxYear: number, currency: string): TaxesDueSummary {
    const rateOf = this.incomeCategories.taxRates();
    const year = yearBounds(taxYear);
    const rows = this.incomes
      .export({
        selection: { filter: { currency }, ranges: [{ column: 'date', gte: year.from, lte: year.to }] },
        sort: [{ column: 'id', order: 'asc' }],
      })
      .filter((row) => (rateOf(row.category_id, taxYear) ?? 0) > 0);
    const ids = rows.map((row) => row.id);
    const charges = this.fees.linkedCharges('incomes', ids, currency);
    const categories = new Map<number, CategoryTaxes>();
    for (const row of rows) {
      const tax_rate = rateOf(row.category_id, taxYear) ?? 0;
      const gross = (row.amount ?? 0) + (charges.adjustments.get(row.id) ?? 0);
      const expected = (gross * tax_rate) / 100;
      const counted = Math.min(charges.taxes.get(row.id) ?? 0, Math.max(0, expected));
      const category = categories.get(row.category_id) ?? { gross: 0, tax_rate, expected: 0, linked: 0 };
      category.gross += gross;
      category.expected += expected;
      category.linked += counted;
      categories.set(row.category_id, category);
    }
    // What is paid for a category is never above what it is expected to pay, as a refund lowers both, and never
    // below 0, as tax returns may be larger than the taxes.
    for (const category of categories.values())
      category.linked = Math.max(0, Math.min(category.linked, category.expected));
    const taxGroups = this.taxes.sum({
      filter: { currency, tax_year: taxYear, withheld: false },
      column: 'amount',
      groupBy: ['original_currency', 'rate_match'],
    });
    const direct = taxGroups.reduce((sum, group) => sum + (group.sum ?? 0), 0);
    const leftOf = (category: CategoryTaxes) => Math.max(0, category.expected - category.linked);
    const left = [...categories.values()].reduce((sum, category) => sum + leftOf(category), 0);
    // Each category takes the same part of what is left of it: all of it when the direct taxes cover everything.
    const part = left > 0 ? Math.min(1, Math.max(0, direct) / left) : 0;
    const settled = this.settled(taxYear);
    const names = this.incomeCategories.labelsBy('name');
    const colors = this.incomeCategories.labelsBy('color');
    const rawCategories = [...categories]
      .map(([category_id, category]) => {
        const paid = category.linked + leftOf(category) * part;
        return {
          category_id,
          category: names.get(category_id) ?? '',
          color: colors.get(category_id) ?? null,
          gross: category.gross,
          tax_rate: category.tax_rate,
          expected: category.expected,
          paid,
          due: settled ? 0 : Math.max(0, category.expected - paid),
        };
      })
      .sort((a, b) => b.expected - a.expected || a.category.localeCompare(b.category));
    const dueBase = rawCategories.reduce((sum, row) => (row.due > 0 ? sum + row.due : sum), 0);
    const by_category: TaxesDueCategory[] = rawCategories.map((row) => ({
      ...row,
      due_percent: shareOf(row.due, dueBase),
    }));
    const total = (key: 'gross' | 'expected' | 'paid' | 'due') => by_category.reduce((sum, row) => sum + row[key], 0);
    const gross = total('gross');
    const expected = total('expected');
    const incomeGroups = rows.map((row) => ({
      original_currency: row.original_currency,
      rate_match: row.rate_match,
      count: 1,
    }));
    return {
      tax_year: taxYear,
      settled,
      gross,
      expected_rate: gross > 0 ? percentage(expected, gross) : null,
      expected,
      paid: total('paid'),
      due: total('due'),
      by_category,
      unconverted: mergeUnconverted([
        summarizeRateQuality([...incomeGroups, ...taxGroups]).unconverted,
        charges.unconverted,
      ]),
    };
  }

  /**
   * What is due of a tax year: the `due` of `forTaxYear`, without reading anything for a settled year.
   * @param taxYear - the tax year.
   * @param currency - a default currency the caller has checked.
   */
  due(taxYear: number, currency: string): number {
    return this.settled(taxYear) ? 0 : this.forTaxYear(taxYear, currency).due;
  }

  /** Whether a tax year is settled: from May 1 of the year after it nothing is due. */
  private settled(taxYear: number): boolean {
    return localDate(this.now()) >= `${taxYear + 1}-05-01`;
  }
}

/** The records without a rate of several reads together: counts added, currencies A to Z once each. */
function mergeUnconverted(parts: UnconvertedSummary[]): UnconvertedSummary {
  return {
    count: parts.reduce((sum, part) => sum + part.count, 0),
    currencies: [...new Set(parts.flatMap((part) => part.currencies))].sort((a, b) => a.localeCompare(b)),
  };
}
