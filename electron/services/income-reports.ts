import type { RateMatch, ReadRepository } from '@db';
import {
  divide,
  foldTopN,
  historyIssues,
  limitIssues,
  monthEnd,
  UNKNOWN_CATEGORY_ID,
  percentage,
  periodReportIssues,
  previousCalendarYear,
  reportPeriodMeta,
  shareOf,
  shares,
  summarizeRateQuality,
  totalsKey,
  wholeMonths,
  yearBounds,
  yearsInRange,
  yoyWithRunRate,
} from './core';
import type {
  DateRange,
  Issue,
  MonthlyDateRange,
  RateMatchCounts,
  ReportPeriodMeta,
  ReportPeriodOptions,
  Result,
  TotalsBy,
  UnconvertedSummary,
  YearRange,
  YoyMetrics,
} from './core';
import type { CurrencyService } from './currencies';
import type { DividendListRow } from './dividends';
import type { FeeService } from './fees';
import type { IncomeCategoryService } from './income-categories';
import type { IncomeListRow } from './incomes';
import type { StockService } from './stocks';

/** Which row of an income report: the incomes of one category, or all the dividends (`category_id: null`). */
export type IncomeRowKey = { source: 'incomes' | 'dividends'; category_id: number | null };

/** The amounts of a row, a month, a year, or all of a report. */
export type IncomeAmounts = {
  /** The gross: the converted amounts with the External charges linked to the records. */
  total: number;
  active: number;
  passive: number;
  expected_tax: number;
  net_income: number;
  /** The records with a rate into the report currency. */
  count: number;
};

/** One row of an income summary. */
export type IncomeSummaryRow = IncomeRowKey &
  IncomeAmounts & {
    category: string;
    color: string | null;
    /** The share of the row among the rows above zero; `null` for a row below zero. */
    total_percent: number | null;
    /** The tax rate of the category in the year of `period.from`; `null` without a rate above 0. */
    tax_rate: number | null;
  };

/** The active and the passive income of a period. */
export type IncomeStructure = {
  active: number;
  passive: number;
  /** The share of the passive income among the active and the passive above zero; `null` when it is below zero. */
  passive_percent: number | null;
  dividends: number;
  /** The passive income without the dividends. */
  passive_incomes: number;
  /** The passive records with a rate. */
  passive_count: number;
  /** The passive income of the whole months of the period per month. */
  passive_monthly_average: number;
  /** The run-rate of the passive income of a partial year; `null` for a whole year. */
  passive_annualized: number | null;
};

export type IncomeMonthlySummaryReport = {
  period: MonthlyDateRange;
  rows: IncomeSummaryRow[];
  totals: IncomeAmounts;
};

/** The amounts of one month of a timeline. */
export type IncomeMonthlyPoint = IncomeAmounts & {
  /** 1..12 */
  month: number;
  /** Whether the period ends inside the month before its last day. */
  partial: boolean;
  /** Whether the month starts after the period. */
  future: boolean;
};

export type IncomeTimelineReport = ReportPeriodMeta & {
  /** The gross of the whole months per month. */
  average: number;
  /** 1..12 of the month of the highest total above 0; `null` without one. */
  peak_month: number | null;
  /** Always 12 months, January first. */
  points: IncomeMonthlyPoint[];
  /** The 12 monthly totals of every row, in the order of the rows of the summary. */
  by_row: (IncomeRowKey & { months: number[] })[];
};

export type IncomeCurrencyMixReport = {
  period: DateRange;
  rows: { currency: string; amount: number; percent: number | null; count: number }[];
  rate_matches: RateMatchCounts;
};

/** The options of the largest incomes. */
export type TopIncomesOptions = ReportPeriodOptions & {
  /** The incomes or the dividends only. */
  source?: IncomeRowKey['source'];
  /** The incomes of one category only. */
  category_id?: number;
  /** The passive records only, or the active ones only. */
  passive?: boolean;
  /** How many, from 1 to 50; 5 by default. */
  limit?: number;
};

/** One of the largest incomes. */
export type TopIncomeRow = IncomeRowKey & {
  id: number;
  date: string;
  description: string | null;
  category: string;
  color: string | null;
  /** The ticker of a dividend; `null` for an income. */
  stock: string | null;
  passive: boolean;
  /** As recorded. */
  original_amount: number;
  original_currency: string;
  /** The gross. */
  amount: number;
};

/** The options of a report over years. */
export type IncomeHistoryOptions = YearRange & {
  currency: string;
  /** The period of the current year, for the run-rate of a partial year. */
  current_period?: DateRange;
};

/** The incomes and the dividends of one year. */
export type IncomeHistoryPoint = IncomeAmounts & {
  year: number;
  /** The change against the year before when it is above 0; otherwise `null`. */
  yoy_percent: number | null;
  /** Whether `current_period` is in this year and ends before December 31. */
  partial: boolean;
  /** The run-rate of a partial year; otherwise `null`. */
  annualized: number | null;
};

/** The gross of every row per year. */
export type IncomeCategoryHistory = {
  rows: (IncomeRowKey & { category: string; color: string | null; total: number; growth_percent: number | null })[];
  /** One total per row, in the order of `rows`. */
  points: { year: number; totals: number[] }[];
  /** All the passive income together. */
  passive: { total: number; growth_percent: number | null; points: { year: number; amount: number }[] };
};

/** The figures of the incomes of a period that other reports reuse. */
export type IncomeTotals = {
  gross: number;
  incomes: number;
  dividends: number;
  active: number;
  passive: number;
  expected_tax: number;
  passive_expected_tax: number;
  /** The records and the fees linked to them without a rate into the report currency. */
  unconverted: UnconvertedSummary;
  /** The incomes and the dividends without a rate, the fees linked to them left out. */
  unconverted_records: UnconvertedSummary;
};

/** One slice of the incomes donut: a row, or `Other` (`source` and `category_id` `null`) for the rest. */
export type IncomeSlice = Omit<IncomeRowKey, 'source'> & {
  source: IncomeRowKey['source'] | null;
  category: string;
  color: string | null;
  total: number;
  total_percent: number | null;
};

export type IncomeSummaryReport = ReportPeriodMeta &
  YoyMetrics & {
    rows: IncomeSummaryRow[];
    /** The amounts of all the records, with the expected tax as a percent of the gross; `null` when it is not above 0. */
    totals: IncomeAmounts & { expected_tax_percent: number | null };
    slices: IncomeSlice[];
    /** The rows folded into the `Other` slice, largest first; empty with 10 slices or fewer. */
    other_categories: IncomeSlice[];
    /** The records and the fees linked to them without a rate into the report currency. */
    unconverted: UnconvertedSummary;
    /** How the records were converted. */
    rate_matches: RateMatchCounts;
    /** The gross of the whole months of the period per month. */
    monthly_average: number;
    structure: IncomeStructure;
  };

/** The name of the row of all the dividends. */
const DIVIDENDS = 'Dividends';

/** What every dividend is: of no category, and passive. */
const DIVIDEND = () => ({ category_id: null, passive: true });

/** One income or dividend of a report period, with its gross. */
type IncomeRecord = IncomeRowKey & {
  id: number;
  date: string;
  description: string | null;
  passive: boolean;
  /** The stock of a dividend; `null` for an income. */
  stock_id: number | null;
  original_amount: number;
  original_currency: string;
  rate_match: RateMatch;
  gross: number;
  expected_tax: number;
  converted: boolean;
  /** 1 for a record with a rate, otherwise 0. */
  count: number;
};

/** What the totals need of a record. */
type TotalsRecord = Pick<
  IncomeRecord,
  'source' | 'date' | 'passive' | 'original_currency' | 'rate_match' | 'gross' | 'expected_tax' | 'count'
> & {
  /** The original currency of every fee linked to the record without a rate. */
  unconverted_fees: string[];
};

/** The incomes or the dividends of one row, passive or active, in one month: what the histories add up. */
type IncomePart = IncomeRowKey & {
  year: number;
  /** 1..12 */
  month: number;
  passive: boolean;
  gross: number;
  /** The taxes linked to the records of the part, its expected tax when its category has no rate. */
  linked_tax: number;
  expected_tax: number;
  /** The records with a rate. */
  count: number;
};

/** What `add` needs of a record or of a part. */
type Contribution = { passive: boolean; gross: number; expected_tax: number; count: number };

/** The records of a period, with those without a rate and the rate quality. */
type Records = {
  items: IncomeRecord[];
  unconverted: UnconvertedSummary;
  rate_matches: RateMatchCounts;
};

/** Reports over the incomes and the dividends in one default currency. Reads only. */
export class IncomeReportService {
  constructor(
    private readonly incomes: ReadRepository<IncomeListRow>,
    private readonly dividends: ReadRepository<DividendListRow>,
    private readonly incomeCategories: IncomeCategoryService,
    private readonly stocks: StockService,
    private readonly currencies: CurrencyService,
    private readonly fees: FeeService,
  ) {}

  /**
   * The incomes and the dividends of a period by row.
   * @param options - default currency and the inclusive date range.
   */
  summary(options: ReportPeriodOptions): Result<IncomeSummaryReport> {
    const issues = this.periodIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const meta = reportPeriodMeta(options);
    const { items: records, unconverted, rate_matches } = this.records(options.currency, meta.period);
    const { rows } = this.table(records, 1, meta.period);
    const totals = sumOf(records);
    const whole = sumOf(records.filter((record) => inRange(record.date, meta.whole_months)));
    const yoy = yoyWithRunRate({
      total: totals.total,
      wholeTotal: whole.total,
      wholeMonths: meta.whole_months.months,
      isPartial: meta.is_partial,
      previousYearTotal: sumOf(this.records(options.currency, previousCalendarYear(meta.period)).items).total,
    });
    return {
      ok: true,
      data: {
        ...meta,
        ...yoy,
        rows,
        totals: {
          ...totals,
          expected_tax_percent: totals.total > 0 ? percentage(totals.expected_tax, totals.total) : null,
        },
        ...donutSlices(rows),
        monthly_average: divide(whole.total, meta.whole_months.months),
        structure: structureOf(records, totals, whole, meta),
        unconverted,
        rate_matches,
      },
    };
  }

  /**
   * The incomes and the dividends of the whole months of a period per month, by row.
   * @param options - default currency and the inclusive date range.
   * @returns the whole months with their number, and the rows and the totals with every amount and count divided by it.
   */
  monthlySummary(options: ReportPeriodOptions): Result<IncomeMonthlySummaryReport> {
    const issues = this.periodIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const period = wholeMonths({ from: options.from, to: options.to });
    const { items } = this.records(options.currency, period);
    return { ok: true, data: { period, ...this.table(items, period.months, period) } };
  }

  /**
   * The incomes and the dividends of a period month by month, over the 12 months of the year it starts in.
   * @param options - default currency and the inclusive date range.
   */
  monthlyTimeline(options: ReportPeriodOptions): Result<IncomeTimelineReport> {
    const issues = this.periodIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const meta = reportPeriodMeta(options);
    const { period } = meta;
    const { items } = this.records(options.currency, period);
    const byMonth = Array.from({ length: 12 }, () => [] as IncomeRecord[]);
    for (const record of items) byMonth[Number(record.date.slice(5, 7)) - 1].push(record);
    const year = period.from.slice(0, 4);
    const points = byMonth.map((records, index) => {
      const month = index + 1;
      const start = `${year}-${String(month).padStart(2, '0')}-01`;
      const future = start > period.to;
      return { month, ...sumOf(records), partial: !future && period.to < monthEnd(start), future };
    });
    const average = divide(
      sumOf(items.filter((record) => inRange(record.date, meta.whole_months))).total,
      meta.whole_months.months,
    );
    const peak = points.reduce<IncomeMonthlyPoint | null>(
      (best, point) => (point.total > (best?.total ?? 0) ? point : best),
      null,
    );
    const by_row = this.table(items, 1, period).rows.map(({ source, category_id }) => {
      const months = Array.from({ length: 12 }, () => 0);
      for (const record of items)
        if (record.source === source && record.category_id === category_id)
          months[Number(record.date.slice(5, 7)) - 1] += record.gross;
      return { source, category_id, months };
    });
    return { ok: true, data: { ...meta, average, peak_month: peak?.month ?? null, points, by_row } };
  }

  /**
   * The gross of a period per original currency of the records.
   * @param options - default currency and the inclusive date range.
   * @returns the currencies of the records with a rate, largest first, then A to Z, and the rate quality.
   */
  currencyMix(options: ReportPeriodOptions): Result<IncomeCurrencyMixReport> {
    const issues = this.periodIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const period = { from: options.from, to: options.to };
    const { items, rate_matches } = this.records(options.currency, period);
    const byCurrency = new Map<string, { amount: number; count: number }>();
    for (const record of items) {
      if (!record.converted) continue;
      const entry = byCurrency.get(record.original_currency) ?? { amount: 0, count: 0 };
      entry.amount += record.gross;
      entry.count += 1;
      byCurrency.set(record.original_currency, entry);
    }
    const mix = [...byCurrency];
    const percents = shares(mix.map(([, entry]) => entry.amount));
    const rows = mix
      .map(([currency, entry], index) => ({
        currency,
        amount: entry.amount,
        percent: percents[index],
        count: entry.count,
      }))
      .sort((a, b) => b.amount - a.amount || a.currency.localeCompare(b.currency));
    return { ok: true, data: { period, rows, rate_matches } };
  }

  /**
   * The incomes and the dividends with the largest gross in a period.
   * @param options - default currency, the inclusive date range, optionally one row (`category_id`, or `source`) and
   * the passive or the active records only, and `limit`, 5 by default.
   * @returns the records with a rate by gross, largest first, then the latest, then by id, the last added first.
   */
  topIncomes(options: TopIncomesOptions): Result<TopIncomeRow[]> {
    const issues = [...this.periodIssues(options), ...limitIssues(options.limit)];
    if (issues.length > 0) return { ok: false, issues };
    const limit = options.limit ?? 5;
    const { items } = this.records(options.currency, { from: options.from, to: options.to });
    const names = this.incomeCategories.labelsBy('name');
    const colors = this.incomeCategories.labelsBy('color');
    const tickers = new Map(this.stocks.choices().map((stock) => [stock.id, stock.ticker]));
    const rows = items
      .filter(
        (record) =>
          record.converted &&
          (options.source === undefined || record.source === options.source) &&
          (options.category_id === undefined || record.category_id === options.category_id) &&
          (options.passive === undefined || record.passive === options.passive),
      )
      .sort((a, b) => b.gross - a.gross || b.date.localeCompare(a.date) || b.id - a.id)
      .slice(0, limit)
      .map((record) => ({
        source: record.source,
        category_id: record.category_id,
        id: record.id,
        date: record.date,
        description: record.description,
        category: record.category_id === null ? DIVIDENDS : (names.get(record.category_id) ?? ''),
        color: record.category_id === null ? null : (colors.get(record.category_id) ?? null),
        stock: record.stock_id === null ? null : (tickers.get(record.stock_id) ?? null),
        passive: record.passive,
        original_amount: record.original_amount,
        original_currency: record.original_currency,
        amount: record.gross,
      }));
    return { ok: true, data: rows };
  }

  /**
   * The incomes and the dividends of every year of a range.
   * @param options - default currency, the inclusive range of years, and optionally the period of the current year.
   * @returns one point per year, oldest first; the expected tax of a year by the rates of that year.
   */
  history(options: IncomeHistoryOptions): Result<IncomeHistoryPoint[]> {
    const issues = historyIssues(options, this.currencies.defaultCodes());
    if (issues.length > 0) return { ok: false, issues };
    const byYear = this.partsByYear(options);
    const partial = partialYear(options.current_period);
    let previous: number | null = null;
    const points = yearsInRange(options).map((year) => {
      const parts = byYear.get(year) ?? [];
      const amounts = sumOf(parts);
      const yoy_percent = previous !== null && previous > 0 ? percentage(amounts.total - previous, previous) : null;
      previous = amounts.total;
      if (partial?.year !== year) return { year, ...amounts, yoy_percent, partial: false, annualized: null };
      const whole = wholeMonths(partial.range);
      // The parts are whole months of the range: a period without a whole month, or whose whole months start
      // before the range, is read for its own days.
      const wholeTotal =
        whole.from.endsWith('-01') && whole.to === monthEnd(whole.to) && whole.from >= yearBounds(options.from).from
          ? sumOf([...byYear.values()].flat().filter((part) => inRange(monthStart(part), whole))).total
          : this.totals(whole, options.currency).gross;
      return { year, ...amounts, yoy_percent, partial: true, annualized: divide(wholeTotal, whole.months) * 12 };
    });
    return { ok: true, data: points };
  }

  /**
   * The gross of every row per year of a range, and of all the passive income together.
   * @param options - default currency, the inclusive range of years, and optionally the period of the current year.
   * @returns the rows with a record in any year, by name, one point per year, oldest first, with the totals in the
   * order of the rows, and the passive income per year.
   */
  categoryHistory(options: IncomeHistoryOptions): Result<IncomeCategoryHistory> {
    const issues = historyIssues(options, this.currencies.defaultCodes());
    if (issues.length > 0) return { ok: false, issues };
    const byYear = this.partsByYear(options);
    const partial = partialYear(options.current_period)?.year ?? null;
    const years = yearsInRange(options).map((year) => ({ year, parts: byYear.get(year) ?? [] }));
    const names = this.incomeCategories.labelsBy('name');
    const colors = this.incomeCategories.labelsBy('color');
    const found = new Map<string, { key: IncomeRowKey; parts: IncomePart[] }>();
    for (const { parts } of years)
      for (const part of parts) {
        const row = found.get(rowId(part)) ?? {
          key: { source: part.source, category_id: part.category_id },
          parts: [],
        };
        row.parts.push(part);
        found.set(rowId(part), row);
      }
    // As in the summary, a row of records without a rate only has nothing in the range.
    const keys = [...found.values()]
      .filter(({ parts }) => {
        const amounts = sumOf(parts);
        return amounts.count > 0 || amounts.total !== 0;
      })
      .filter(
        ({ key, parts }) =>
          !isZeroUnknown(key, ...years.map(({ year }) => sumOf(parts.filter((part) => part.year === year)).total)),
      )
      .map(({ key }) => key);
    const yearly = years.map(({ year, parts }) => {
      const totals = new Map<string, number>();
      for (const part of parts) totals.set(rowId(part), (totals.get(rowId(part)) ?? 0) + part.gross);
      return { year, totals };
    });
    const rows = keys
      .map((key) => {
        const series = yearly.map(({ year, totals }) => ({ year, amount: totals.get(rowId(key)) ?? 0 }));
        return {
          ...key,
          category: key.category_id === null ? DIVIDENDS : (names.get(key.category_id) ?? ''),
          color: key.category_id === null ? null : (colors.get(key.category_id) ?? null),
          total: series.reduce((sum, point) => sum + point.amount, 0),
          growth_percent: growth(series, partial),
        };
      })
      .sort((a, b) => a.category.localeCompare(b.category));
    const points = yearly.map(({ year, totals }) => ({ year, totals: rows.map((row) => totals.get(rowId(row)) ?? 0) }));
    const passivePoints = years.map(({ year, parts }) => ({ year, amount: sumOf(parts).passive }));
    const passive = {
      total: passivePoints.reduce((sum, point) => sum + point.amount, 0),
      growth_percent: growth(passivePoints, partial),
      points: passivePoints,
    };
    return { ok: true, data: { rows, points, passive } };
  }

  /**
   * The incomes and the dividends of every year of a range, by row, passive or active, and month, by year. The
   * amounts are summed by the database; only the ids, rows, and dates of the records are read, to add the charges
   * linked to them. The expected tax of a part is by the rate of its category in its year.
   * @param options - default currency and the inclusive range of years.
   */
  private partsByYear(options: IncomeHistoryOptions): Map<number, IncomePart[]> {
    const { currency } = options;
    const range = { from: yearBounds(options.from).from, to: yearBounds(options.to).to };
    const ranges = [{ column: 'date' as const, gte: range.from, lte: range.to }];
    const parts = new Map<string, IncomePart>();
    const partOf = (key: IncomeRowKey, passive: boolean, year: number, month: number): IncomePart => {
      const id = `${rowId(key)}:${passive}:${year}:${month}`;
      const part = parts.get(id) ?? {
        ...key,
        year,
        month,
        passive,
        gross: 0,
        linked_tax: 0,
        expected_tax: 0,
        count: 0,
      };
      parts.set(id, part);
      return part;
    };
    const sums = {
      column: 'amount' as const,
      filter: { currency },
      ranges,
      yearOf: 'date' as const,
      monthOf: 'date' as const,
    };
    // One group per record, read only for the currency and the years asked: its amount, row, and month.
    const add = (
      source: IncomeRowKey['source'],
      records: {
        id: number;
        category_id: number | null;
        passive: boolean;
        year: number;
        month: number;
        sum: number | null;
        filled: number;
      }[],
    ) => {
      const charges = this.fees.linkedCharges(
        source,
        records.map((record) => record.id),
        currency,
      );
      for (const record of records) {
        const part = partOf({ source, category_id: record.category_id }, record.passive, record.year, record.month);
        part.gross += (record.sum ?? 0) + (charges.adjustments.get(record.id) ?? 0);
        part.linked_tax += charges.taxes.get(record.id) ?? 0;
        part.count += record.filled;
      }
    };
    add(
      'incomes',
      this.incomes
        .sum({ ...sums, groupBy: ['id', 'category_id', 'passive'] })
        .map((group) => ({ ...group, year: group.year ?? 0, month: group.month ?? 0 })),
    );
    add(
      'dividends',
      this.dividends.sum({ ...sums, groupBy: ['id'] }).map((group) => ({
        ...group,
        category_id: null,
        passive: true,
        year: group.year ?? 0,
        month: group.month ?? 0,
      })),
    );
    const rateOf = this.incomeCategories.taxRates();
    const byYear = new Map<number, IncomePart[]>();
    for (const part of parts.values()) {
      const rate = part.category_id === null ? 0 : (rateOf(part.category_id, part.year) ?? 0);
      // Without a rate the part is expected to pay what was withheld from its records.
      part.expected_tax = rate > 0 ? (part.gross * rate) / 100 : part.linked_tax;
      const list = byYear.get(part.year) ?? [];
      list.push(part);
      byYear.set(part.year, list);
    }
    return byYear;
  }

  /**
   * The figures of the incomes of a period that other reports reuse: the one place they are worked out.
   * Checks nothing and answers plain values, so it is not listed for IPC.
   * @param period - the inclusive date range, checked by the caller.
   * @param currency - a default currency the caller has checked.
   */
  totals(period: DateRange, currency: string): IncomeTotals {
    return incomeTotals(this.summedRecords(currency, { from: period.from, to: period.to }));
  }

  /**
   * The figures of `totals` of a period split by month or by year, in one read; a fee without a rate goes with the
   * record it is linked to. Checks nothing and answers plain values, so it is not listed for IPC.
   * @param period - the inclusive date range, checked by the caller.
   * @param currency - a default currency the caller has checked.
   * @param by - by month or by year.
   * @returns by `YYYY-MM` or `YYYY`, only the months or the years with records; they add up to `totals`.
   */
  totalsBy(period: DateRange, currency: string, by: TotalsBy): Map<string, IncomeTotals> {
    const byKey = new Map<string, TotalsRecord[]>();
    for (const record of this.summedRecords(currency, { from: period.from, to: period.to })) {
      const key = totalsKey(by, record.date);
      const list = byKey.get(key) ?? [];
      list.push(record);
      byKey.set(key, list);
    }
    return new Map([...byKey].sort(([a], [b]) => a.localeCompare(b)).map(([key, items]) => [key, incomeTotals(items)]));
  }

  /**
   * The rows of records, largest gross first, then by name, and their totals.
   * @param records - the records of a period.
   * @param divisor - every amount and count is divided by it.
   * @param period - the period: the tax rate shown is of the year of its first day.
   */
  private table(
    records: IncomeRecord[],
    divisor: number,
    period: DateRange,
  ): { rows: IncomeSummaryRow[]; totals: IncomeAmounts } {
    const names = this.incomeCategories.labelsBy('name');
    const colors = this.incomeCategories.labelsBy('color');
    const rateOf = this.incomeCategories.taxRates();
    const year = Number(period.from.slice(0, 4));
    const byRow = new Map<string, { key: IncomeRowKey; records: IncomeRecord[] }>();
    for (const record of records) {
      const id = rowId(record);
      const row = byRow.get(id) ?? { key: { source: record.source, category_id: record.category_id }, records: [] };
      row.records.push(record);
      byRow.set(id, row);
    }
    // A row of records without a rate only has nothing in the period, unless it has an expected tax.
    const kept = [...byRow.values()]
      .map(({ key, records: list }) => ({ key, amounts: divideAmounts(sumOf(list), divisor) }))
      .filter(({ amounts }) => amounts.count > 0 || amounts.total !== 0 || amounts.expected_tax !== 0)
      .filter(({ key, amounts }) => !isZeroUnknown(key, amounts.total, amounts.expected_tax));
    // A share is counted among the rows above zero: a row of reversals takes nothing from the others.
    const base = kept.reduce((sum, row) => sum + Math.max(0, row.amounts.total), 0);
    const rows = kept
      .map(({ key, amounts }) => ({
        ...key,
        category: key.category_id === null ? DIVIDENDS : (names.get(key.category_id) ?? ''),
        color: key.category_id === null ? null : (colors.get(key.category_id) ?? null),
        ...amounts,
        total_percent: shareOf(amounts.total, base),
        tax_rate: key.category_id === null ? null : positiveOrNull(rateOf(key.category_id, year)),
      }))
      .sort((a, b) => b.total - a.total || a.category.localeCompare(b.category));
    return { rows, totals: divideAmounts(sumOf(records), divisor) };
  }

  /**
   * The incomes and the dividends of a period with their gross, and the records and the fees without a rate.
   * @param currency - a default currency the caller has checked.
   * @param period - the days of the records.
   */
  private records(currency: string, period: DateRange): Records {
    const selection = { filter: { currency }, ranges: [{ column: 'date' as const, gte: period.from, lte: period.to }] };
    const sort = [{ column: 'id' as const, order: 'asc' as const }];
    const rateOf = this.incomeCategories.taxRates();
    const incomes = this.withCharges(
      'incomes',
      this.incomes.export({ selection, sort }),
      currency,
      (row) => ({ category_id: row.category_id, passive: row.passive }),
      rateOf,
    );
    const dividends = this.withCharges(
      'dividends',
      this.dividends.export({ selection, sort }),
      currency,
      DIVIDEND,
      rateOf,
    );
    const items = [...incomes.items, ...dividends.items];
    const quality = summarizeRateQuality(
      items.map((record) => ({ original_currency: record.original_currency, rate_match: record.rate_match, count: 1 })),
    );
    return {
      items,
      unconverted: mergeUnconverted([quality.unconverted, incomes.unconverted, dividends.unconverted]),
      rate_matches: quality.rate_matches,
    };
  }

  /**
   * The incomes and the dividends of a period with what `totals` needs of each: the amounts are summed by the
   * database one group per record, and the charges of all of them are read once.
   * @param currency - a default currency the caller has checked.
   * @param period - the days of the records.
   */
  private summedRecords(currency: string, period: DateRange): TotalsRecord[] {
    const sums = {
      column: 'amount' as const,
      filter: { currency },
      ranges: [{ column: 'date' as const, gte: period.from, lte: period.to }],
      yearOf: 'date' as const,
      monthOf: 'date' as const,
    };
    const rateOf = this.incomeCategories.taxRates();
    const add = (
      source: IncomeRowKey['source'],
      groups: {
        id: number;
        category_id: number | null;
        passive: boolean;
        original_currency: string;
        rate_match: RateMatch;
        year?: number;
        month?: number;
        sum: number | null;
        filled: number;
      }[],
    ): TotalsRecord[] => {
      const charges = this.fees.linkedCharges(
        source,
        groups.map((group) => group.id),
        currency,
      );
      return groups.map((group) => {
        const year = group.year ?? 0;
        const gross = (group.sum ?? 0) + (charges.adjustments.get(group.id) ?? 0);
        const rate = group.category_id === null ? 0 : (rateOf(group.category_id, year) ?? 0);
        return {
          source,
          date: `${year}-${String(group.month ?? 0).padStart(2, '0')}-01`,
          passive: group.passive,
          original_currency: group.original_currency,
          rate_match: group.rate_match,
          gross,
          // Without a rate the record is expected to pay what was withheld from it.
          expected_tax: rate > 0 ? (gross * rate) / 100 : (charges.taxes.get(group.id) ?? 0),
          count: group.filled,
          unconverted_fees: charges.unconverted_by.get(group.id) ?? [],
        };
      });
    };
    return [
      ...add(
        'incomes',
        this.incomes.sum({ ...sums, groupBy: ['id', 'category_id', 'passive', 'original_currency', 'rate_match'] }),
      ),
      ...add(
        'dividends',
        this.dividends
          .sum({ ...sums, groupBy: ['id', 'original_currency', 'rate_match'] })
          .map((group) => ({ ...group, ...DIVIDEND() })),
      ),
    ];
  }

  /** The records of one table with their gross, the charges of all of them read once. */
  private withCharges<R extends IncomeListRow | DividendListRow>(
    source: IncomeRowKey['source'],
    rows: R[],
    currency: string,
    kindOf: (row: R) => { category_id: number | null; passive: boolean },
    rateOf: (categoryId: number, year?: number) => number | null,
  ): { items: IncomeRecord[]; unconverted: UnconvertedSummary } {
    const charges = this.fees.linkedCharges(
      source,
      rows.map((row) => row.id),
      currency,
    );
    const items = rows.map((row) => {
      const { category_id, passive } = kindOf(row);
      const gross = (row.amount ?? 0) + (charges.adjustments.get(row.id) ?? 0);
      const rate = category_id === null ? 0 : (rateOf(category_id, Number(row.date.slice(0, 4))) ?? 0);
      return {
        source,
        category_id,
        id: row.id,
        date: row.date,
        description: row.description,
        passive,
        stock_id: 'stock_id' in row ? row.stock_id : null,
        original_amount: row.original_amount,
        original_currency: row.original_currency,
        rate_match: row.rate_match,
        gross,
        // Without a rate the record is expected to pay what was withheld from it.
        expected_tax: rate > 0 ? (gross * rate) / 100 : (charges.taxes.get(row.id) ?? 0),
        converted: row.amount !== null,
        count: row.amount !== null ? 1 : 0,
      };
    });
    return { items, unconverted: charges.unconverted };
  }

  /** Checks the options of a report of one period. */
  private periodIssues(options: ReportPeriodOptions): Issue[] {
    return periodReportIssues(options, this.currencies.defaultCodes());
  }
}

/** Most rows the donut shows one by one; with more, the largest `DONUT_SLICES - 1` and `Other` are shown. */
const DONUT_SLICES = 10;

/** The name of the slice of the smaller rows. */
const OTHER = 'Other';

/**
 * The slices of the incomes donut over the rows above zero.
 * @param rows - the rows of a summary, largest first.
 * @returns up to `DONUT_SLICES` slices, `Other` last, and the rows folded into it.
 */
function donutSlices(rows: IncomeSummaryRow[]): { slices: IncomeSlice[]; other_categories: IncomeSlice[] } {
  const slices = rows
    .filter((row) => row.total > 0)
    .map(({ source, category_id, category, color, total, total_percent }) => ({
      source,
      category_id,
      category,
      color,
      total,
      total_percent,
    }));
  const base = slices.reduce((sum, slice) => sum + slice.total, 0);
  const folded = foldTopN<IncomeSlice>(slices, DONUT_SLICES, (tail) => {
    const rest = tail.reduce((sum, slice) => sum + slice.total, 0);
    return {
      source: null,
      category_id: null,
      category: OTHER,
      color: null,
      total: rest,
      total_percent: percentage(rest, base),
    };
  });
  return { slices: folded.items, other_categories: folded.folded };
}

/** The figures of records that other reports reuse; see `IncomeReportService.totals`. */
function incomeTotals(items: TotalsRecord[]): IncomeTotals {
  const all = sumOf(items);
  const dividends = sumOf(items.filter((record) => record.source === 'dividends')).total;
  const unconverted_records = summarizeRateQuality(
    items.map((record) => ({ original_currency: record.original_currency, rate_match: record.rate_match, count: 1 })),
  ).unconverted;
  const fees = items.flatMap((record) => record.unconverted_fees);
  return {
    gross: all.total,
    incomes: all.total - dividends,
    dividends,
    active: all.active,
    passive: all.passive,
    expected_tax: all.expected_tax,
    passive_expected_tax: sumOf(items.filter((record) => record.passive)).expected_tax,
    unconverted: mergeUnconverted([unconverted_records, { count: fees.length, currencies: fees }]),
    unconverted_records,
  };
}

/** The records without a rate of several reads together: counts added, currencies A to Z once each. */
function mergeUnconverted(parts: UnconvertedSummary[]): UnconvertedSummary {
  return {
    count: parts.reduce((sum, part) => sum + part.count, 0),
    currencies: [...new Set(parts.flatMap((part) => part.currencies))].sort((a, b) => a.localeCompare(b)),
  };
}

/**
 * The active and the passive income of a period.
 * @param records - the records of the period.
 * @param totals - their amounts.
 * @param whole - the amounts of the records of its whole months.
 * @param meta - the period.
 */
function structureOf(
  records: IncomeRecord[],
  totals: IncomeAmounts,
  whole: IncomeAmounts,
  meta: ReportPeriodMeta,
): IncomeStructure {
  const dividends = records.filter((record) => record.source === 'dividends').reduce((sum, r) => sum + r.gross, 0);
  const passive_monthly_average = divide(whole.passive, meta.whole_months.months);
  return {
    active: totals.active,
    passive: totals.passive,
    passive_percent: shares([totals.passive, totals.active])[0],
    dividends,
    passive_incomes: totals.passive - dividends,
    passive_count: records.filter((record) => record.passive && record.converted).length,
    passive_monthly_average,
    passive_annualized: meta.is_partial ? passive_monthly_average * 12 : null,
  };
}

/** The amounts of records or parts added together. */
function sumOf(records: Contribution[]): IncomeAmounts {
  const amounts = empty();
  for (const record of records) add(amounts, record);
  return amounts;
}

/**
 * Whether a row is the Unknown category with every given amount 0: such a row is not shown.
 * @param key - the row.
 * @param amounts - the row's amounts in the report.
 */
function isZeroUnknown(key: IncomeRowKey, ...amounts: number[]): boolean {
  return key.category_id === UNKNOWN_CATEGORY_ID && amounts.every((amount) => amount === 0);
}

/** The first day of the month of a part. */
function monthStart(part: IncomePart): string {
  return `${part.year}-${String(part.month).padStart(2, '0')}-01`;
}

/** Whether a day is inside a range. */
function inRange(date: string, range: DateRange): boolean {
  return date >= range.from && date <= range.to;
}

/**
 * The current year when its period ends before December 31.
 * @param currentPeriod - the period of the current year, possibly missing.
 * @returns the year and the period; `null` for a whole year or without a period.
 */
function partialYear(currentPeriod?: DateRange): { year: number; range: DateRange } | null {
  if (!currentPeriod) return null;
  const year = Number(currentPeriod.to.slice(0, 4));
  return currentPeriod.to < `${year}-12-31` ? { year, range: currentPeriod } : null;
}

/**
 * The growth of a series of years: from its first year above 0 to its latest year, a partial year left out.
 * @param series - the amount of every year, oldest first.
 * @param partialYear - the partial current year, or `null`.
 * @returns the percent; `null` without a year above 0 before the latest one.
 */
function growth(series: { year: number; amount: number }[], partialYear: number | null): number | null {
  const eligible = series.filter((point) => point.year !== partialYear);
  const firstIndex = eligible.findIndex((point) => point.amount > 0);
  if (firstIndex === -1 || firstIndex >= eligible.length - 1) return null;
  const first = eligible[firstIndex].amount;
  return percentage(eligible[eligible.length - 1].amount - first, first);
}

/** A rate above 0, or `null`. */
function positiveOrNull(rate: number | null): number | null {
  return rate !== null && rate > 0 ? rate : null;
}

/** Every amount and the count divided by `divisor`; 0 when it is 0. */
function divideAmounts(amounts: IncomeAmounts, divisor: number): IncomeAmounts {
  return {
    total: divide(amounts.total, divisor),
    active: divide(amounts.active, divisor),
    passive: divide(amounts.passive, divisor),
    expected_tax: divide(amounts.expected_tax, divisor),
    net_income: divide(amounts.net_income, divisor),
    count: divide(amounts.count, divisor),
  };
}

/** Empty amounts. */
function empty(): IncomeAmounts {
  return { total: 0, active: 0, passive: 0, expected_tax: 0, net_income: 0, count: 0 };
}

/** Adds one record or part to amounts. */
function add(amounts: IncomeAmounts, record: Contribution): void {
  amounts.total += record.gross;
  if (record.passive) amounts.passive += record.gross;
  else amounts.active += record.gross;
  amounts.expected_tax += record.expected_tax;
  amounts.net_income += record.gross - record.expected_tax;
  amounts.count += record.count;
}

/** The key of the row of a record. */
function rowId(key: IncomeRowKey): string {
  return `${key.source}:${key.category_id}`;
}
