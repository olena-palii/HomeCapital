import type { ReadRepository } from '@db';
import { localDate, mergeUnconverted, percentage, shareOf, summarizeRateQuality, yearBounds } from './core';
import type { UnconvertedSummary } from './core';
import type { FeeService } from './fees';
import type { IncomeCategoryService } from './income-categories';
import type { IncomeListRow } from './incomes';
import type { TaxListRow } from './taxes';

export type TaxesDueCategory = {
  category_id: number;
  category: string;
  color: string | null;
  gross: number;
  tax_rate: number;
  expected: number;
  paid: number;
  due: number;
  due_percent: number | null;
};

export type TaxesDueSummary = {
  tax_year: number;
  settled: boolean;
  gross: number;
  expected_rate: number | null;
  expected: number;
  paid: number;
  due: number;
  by_category: TaxesDueCategory[];
  unconverted: UnconvertedSummary;
};

const TAX_YEAR_SETTLES_ON_NEXT_YEAR = '05-01';

type CategoryTaxes = { gross: number; tax_rate: number; expected: number; linkedPaid: number };

export class TaxesDueService {
  constructor(
    private readonly incomes: ReadRepository<IncomeListRow>,
    private readonly taxes: ReadRepository<TaxListRow>,
    private readonly incomeCategories: IncomeCategoryService,
    private readonly fees: FeeService,
    private readonly now: () => Date = () => new Date(),
  ) {}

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
      const category = categories.get(row.category_id) ?? { gross: 0, tax_rate, expected: 0, linkedPaid: 0 };
      category.gross += gross;
      category.expected += expected;
      category.linkedPaid += counted;
      categories.set(row.category_id, category);
    }
    for (const category of categories.values())
      category.linkedPaid = Math.max(0, Math.min(category.linkedPaid, category.expected));
    const taxGroups = this.taxes.sum({
      filter: { currency, tax_year: taxYear, withheld: false },
      column: 'amount',
      groupBy: ['original_currency', 'rate_match'],
    });
    const direct = taxGroups.reduce((sum, group) => sum + (group.sum ?? 0), 0);
    const leftOf = (category: CategoryTaxes) => Math.max(0, category.expected - category.linkedPaid);
    const left = [...categories.values()].reduce((sum, category) => sum + leftOf(category), 0);
    const directShareOfLeft = left > 0 ? Math.min(1, Math.max(0, direct) / left) : 0;
    const settled = this.settled(taxYear);
    const names = this.incomeCategories.labelsBy('name');
    const colors = this.incomeCategories.labelsBy('color');
    const rawCategories = [...categories]
      .map(([category_id, category]) => {
        const paid = category.linkedPaid + leftOf(category) * directShareOfLeft;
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

  due(taxYear: number, currency: string): number {
    return this.settled(taxYear) ? 0 : this.forTaxYear(taxYear, currency).due;
  }

  private settled(taxYear: number): boolean {
    return localDate(this.now()) >= `${taxYear + 1}-${TAX_YEAR_SETTLES_ON_NEXT_YEAR}`;
  }
}
