import {
  divide,
  historyIssues,
  inWholeMonths,
  mergeUnconverted,
  monthEnd,
  percentage,
  periodReportIssues,
  previousCalendarYear,
  reportPeriodMeta,
  seriesGrowth,
  wholeMonths,
  yearBounds,
  yearsInRange,
  yoyWithRunRate,
} from './core';
import type {
  DateRange,
  Issue,
  ReportPeriodMeta,
  ReportPeriodOptions,
  Result,
  TotalsBy,
  UnconvertedSummary,
  YearRange,
  YoyMetrics,
} from './core';
import type { CurrencyService } from './currencies';
import type { ExpenseReportService, ExpenseTotals } from './expense-reports';
import type { IncomeReportService, IncomeTotals } from './income-reports';
import type { InvestmentReportService, InvestmentTotals } from './investment-reports';
import type { TaxFeeReportService, TaxFeeTotals } from './tax-fee-reports';

/** The figures of a period, a month, or a year of the cash flow. */
export type CashFlowAmounts = {
  /** The incomes and the dividends as whole amounts, of `IncomeReportService`. */
  gross_income: number;
  incomes: number;
  dividends: number;
  /** Every tax by its payment date, of `TaxFeeReportService`. */
  taxes: number;
  /** The commissions and the hidden fees of transfers, of `TaxFeeReportService`. */
  fees: number;
  commissions: number;
  hidden_fees: number;
  /** `gross_income - taxes - fees`. */
  net_income: number;
  /** Every expense, refunds with their sign, of `ExpenseReportService`. */
  expenses: number;
  /** `net_income - expenses`. */
  net_savings: number;
  /** The buys less the sells of stocks, of `InvestmentReportService`. */
  net_invested: number;
  /** `net_savings - net_invested`: what was left as cash, an estimate from the records, not a balance. */
  liquid_cash: number;
  /** The net savings as a percent of the net income; `null` when the net income is not above 0. */
  savings_rate: number | null;
};

/** A part of the gross income: where it went. */
export type CashFlowPartKey = 'expenses' | 'net_invested' | 'taxes' | 'fees' | 'liquid_cash';

/** The parts in the order they are listed among equals. */
const PART_KEYS: readonly CashFlowPartKey[] = ['expenses', 'net_invested', 'taxes', 'fees', 'liquid_cash'];

export type CashFlowSummaryReport = ReportPeriodMeta &
  CashFlowAmounts & {
    /** The net invested as a percent of the net income; `null` when the net income is not above 0. */
    invested_rate: number | null;
    /** The net income as a percent of the gross income; `null` when the gross income is not above 0. */
    net_income_percent: number | null;
    /** The net savings as a percent of the gross income; `null` when the gross income is not above 0. */
    net_savings_percent: number | null;
    /** The liquid cash as a percent of the net savings; `null` when the net savings are not above 0. */
    liquid_cash_percent: number | null;
    /** The net savings against the year before, a partial year by its run-rate. */
    net_savings_yoy: YoyMetrics;
    /** The net invested against the year before, a partial year by its run-rate. */
    net_invested_yoy: YoyMetrics;
    /** Every figure of the whole months of the period per month. */
    monthly_average: CashFlowAmounts;
    /**
     * Where the gross income went, largest first; the parts always add up to the gross income. A part not above zero
     * has no percent of the gross income, and neither has any part when the gross income is not above 0.
     */
    breakdown: { key: CashFlowPartKey; amount: number; percent: number | null }[];
    /** The records without a rate into the report currency, each named once. */
    unconverted: UnconvertedSummary;
  };

/** The figures of the cash flow of a period that other reports reuse. */
export type CashFlowTotals = CashFlowAmounts & {
  /** The records without a rate into the report currency, each named once. */
  unconverted: UnconvertedSummary;
};

/** One month of a timeline. */
export type CashFlowMonthlyPoint = CashFlowAmounts & {
  /** 1..12 */
  month: number;
  /** Whether the period ends inside the month before its last day. */
  partial: boolean;
  /** Whether the month starts after the period. */
  future: boolean;
};

export type CashFlowTimelineReport = ReportPeriodMeta & {
  /** The gross income of the whole months per month. */
  gross_income_average: number;
  /** The net savings of the whole months per month. */
  net_savings_average: number;
  /** Always 12 months, January first. */
  points: CashFlowMonthlyPoint[];
  /** Of the period. */
  totals: CashFlowAmounts;
};

/** The options of a report over years. */
export type CashFlowHistoryOptions = YearRange & {
  currency: string;
  /** The period of the current year: the flows of that year stop at its last day. */
  current_period?: DateRange;
};

/** The cash flow of one year. */
export type CashFlowHistoryPoint = CashFlowAmounts & {
  year: number;
  /** The change of the net savings against the year before when that is above 0; otherwise `null`. */
  net_savings_yoy_percent: number | null;
  /** Whether `current_period` is in this year and ends before December 31. */
  partial: boolean;
  /** The run-rate of the gross income of a partial year; otherwise `null`. */
  gross_income_annualized: number | null;
};

/** One line of the multi-year trends. */
export type CashFlowTrendKey =
  'gross_income' | 'taxes' | 'fees' | 'net_savings' | 'expenses' | 'net_invested' | 'liquid_cash';

/** The keys of the multi-year trends, in the order they are returned. */
const TREND_KEYS: readonly CashFlowTrendKey[] = [
  'gross_income',
  'taxes',
  'fees',
  'net_savings',
  'expenses',
  'net_invested',
  'liquid_cash',
];

export type CashFlowTrendRow = {
  key: CashFlowTrendKey;
  /** From the first whole year above 0 to the latest whole year; `null` without two such years. */
  growth_percent: number | null;
  /** One point per year of the range, oldest first. */
  points: { year: number; amount: number; partial: boolean }[];
};

/** In the order of `CashFlowTrendKey`. */
export type CashFlowTrends = { rows: CashFlowTrendRow[] };

/** What the cash flow takes of its owners for a period, a month, or a year. */
type Flows = {
  gross_income: number;
  incomes: number;
  dividends: number;
  taxes: number;
  fees: number;
  commissions: number;
  hidden_fees: number;
  expenses: number;
  net_invested: number;
  /** Each record without a rate named once, by its owner. */
  unconverted: UnconvertedSummary;
};

/** The flows of nothing. */
const NO_FLOWS: Flows = {
  gross_income: 0,
  incomes: 0,
  dividends: 0,
  taxes: 0,
  fees: 0,
  commissions: 0,
  hidden_fees: 0,
  expenses: 0,
  net_invested: 0,
  unconverted: { count: 0, currencies: [] },
};

/** The amounts of the flows, the unconverted left out. */
const FLOW_AMOUNTS = [
  'gross_income',
  'incomes',
  'dividends',
  'taxes',
  'fees',
  'commissions',
  'hidden_fees',
  'expenses',
  'net_invested',
] as const;

/**
 * The cash flow in one default currency: where the income of a period went. It works out nothing about a record:
 * every figure is of the report that owns it. Reads only.
 */
export class CashFlowReportService {
  constructor(
    private readonly incomeReports: IncomeReportService,
    private readonly taxFeeReports: TaxFeeReportService,
    private readonly expenseReports: ExpenseReportService,
    private readonly investmentReports: InvestmentReportService,
    private readonly currencies: CurrencyService,
  ) {}

  /**
   * The cash flow of a period.
   * @param options - default currency and the inclusive date range.
   */
  summary(options: ReportPeriodOptions): Result<CashFlowSummaryReport> {
    const issues = this.periodIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const meta = reportPeriodMeta(options);
    const before = previousCalendarYear(meta.period);
    const months = (from: string, to: string) => (key: string) => key >= from.slice(0, 7) && key <= to.slice(0, 7);
    // A period from the first day of a month is read by month with the year before in one read of each owner: no
    // month of it holds a day outside it.
    const together = meta.period.from.endsWith('-01');
    const read = this.flowsBy(
      together ? { from: before.from, to: meta.period.to } : meta.period,
      options.currency,
      'month',
    );
    const byMonth = new Map([...read].filter(([key]) => months(meta.period.from, meta.period.to)(key)));
    const previousFlows = together
      ? addFlows([...read].filter(([key]) => months(before.from, before.to)(key)).map(([, month]) => month))
      : this.flows(before, options.currency);
    const flows = addFlows([...byMonth.values()]);
    const whole = addFlows(
      [...byMonth].filter(([key]) => inWholeMonths(`${key}-01`, meta.whole_months)).map(([, month]) => month),
    );
    const amounts = amountsOf(flows);
    const wholeAmounts = amountsOf(whole);
    const previous = amountsOf(previousFlows);
    const yoy = (key: 'net_savings' | 'net_invested') =>
      yoyWithRunRate({
        total: amounts[key],
        wholeTotal: wholeAmounts[key],
        wholeMonths: meta.whole_months.months,
        isPartial: meta.is_partial,
        previousYearTotal: previous[key],
      });
    return {
      ok: true,
      data: {
        ...meta,
        ...amounts,
        invested_rate: ofNetIncome(amounts.net_invested, amounts.net_income),
        net_income_percent: positiveShare(amounts.net_income, amounts.gross_income, true),
        net_savings_percent: positiveShare(amounts.net_savings, amounts.gross_income, true),
        liquid_cash_percent: positiveShare(amounts.liquid_cash, amounts.net_savings, true),
        net_savings_yoy: yoy('net_savings'),
        net_invested_yoy: yoy('net_invested'),
        monthly_average: amountsOf(divideFlows(whole, meta.whole_months.months)),
        breakdown: breakdownOf(amounts),
        unconverted: flows.unconverted,
      },
    };
  }

  /**
   * The cash flow of a period month by month, over the 12 months of the year it starts in.
   * @param options - default currency and the inclusive date range.
   */
  monthlyTimeline(options: ReportPeriodOptions): Result<CashFlowTimelineReport> {
    const issues = this.periodIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const meta = reportPeriodMeta(options);
    const { period } = meta;
    const byMonth = this.flowsBy(period, options.currency, 'month');
    const year = period.from.slice(0, 4);
    const points = Array.from({ length: 12 }, (_, index) => {
      const month = index + 1;
      const key = `${year}-${String(month).padStart(2, '0')}`;
      const start = `${key}-01`;
      const future = start > period.to;
      return {
        ...amountsOf(byMonth.get(key) ?? NO_FLOWS),
        month,
        partial: !future && period.to < monthEnd(start),
        future,
      };
    });
    const whole = amountsOf(
      divideFlows(
        addFlows(
          [...byMonth].filter(([key]) => inWholeMonths(`${key}-01`, meta.whole_months)).map(([, flows]) => flows),
        ),
        meta.whole_months.months,
      ),
    );
    return {
      ok: true,
      data: {
        ...meta,
        gross_income_average: whole.gross_income,
        net_savings_average: whole.net_savings,
        points,
        totals: amountsOf(addFlows([...byMonth.values()])),
      },
    };
  }

  /**
   * The cash flow of every year of a range.
   * @param options - default currency, the inclusive range of years, and optionally the period of the current year.
   * @returns one point per year, oldest first; the year of `current_period` up to its last day.
   */
  history(options: CashFlowHistoryOptions): Result<CashFlowHistoryPoint[]> {
    const issues = historyIssues(options, this.currencies.defaultCodes());
    if (issues.length > 0) return { ok: false, issues };
    const { years, partial, amountsByYear } = this.yearlyAmounts(options);
    let previous: number | null = null;
    const points = years.map((year) => {
      const amounts = amountsByYear.get(year)!;
      const net_savings_yoy_percent =
        previous !== null && previous > 0 ? percentage(amounts.net_savings - previous, previous) : null;
      previous = amounts.net_savings;
      if (partial?.year !== year)
        return { year, ...amounts, net_savings_yoy_percent, partial: false, gross_income_annualized: null };
      const whole = wholeMonths(partial.range);
      const wholeGross = this.incomeReports.totals(whole, options.currency).gross;
      return {
        year,
        ...amounts,
        net_savings_yoy_percent,
        partial: true,
        gross_income_annualized: divide(wholeGross, whole.months) * 12,
      };
    });
    return { ok: true, data: points };
  }

  /**
   * The years of `history` per line, with the growth from the first whole year above 0 to the latest whole year.
   * @param options - default currency, the inclusive range of years, and optionally the period of the current year.
   */
  trends(options: CashFlowHistoryOptions): Result<CashFlowTrends> {
    const issues = historyIssues(options, this.currencies.defaultCodes());
    if (issues.length > 0) return { ok: false, issues };
    const { years, partial, amountsByYear } = this.yearlyAmounts(options);
    const rows: CashFlowTrendRow[] = TREND_KEYS.map((key) => {
      const points = years.map((year) => ({
        year,
        amount: amountsByYear.get(year)![key],
        partial: partial?.year === year,
      }));
      return { key, growth_percent: seriesGrowth(points.filter((point) => !point.partial)), points };
    });
    return { ok: true, data: { rows } };
  }

  /**
   * The cash flow amounts of every year in `options`, one read per owner.
   * @param options - already validated by the caller.
   */
  private yearlyAmounts(options: CashFlowHistoryOptions): {
    years: number[];
    partial: { year: number; range: DateRange } | null;
    amountsByYear: Map<number, CashFlowAmounts>;
  } {
    const { currency } = options;
    const years = yearsInRange(options);
    const range = { from: yearBounds(options.from).from, to: yearBounds(options.to).to };
    const current = partialYear(options.current_period);
    const partial = current !== null && years.includes(current.year) ? current : null;
    // The year of the current period stops at its last day: the days after it are read only for later years.
    const byYear = partial
      ? new Map([
          ...this.flowsBy({ from: range.from, to: partial.range.to }, currency, 'year'),
          ...(partial.year < options.to
            ? this.flowsBy({ from: yearBounds(partial.year + 1).from, to: range.to }, currency, 'year')
            : []),
        ])
      : this.flowsBy(range, currency, 'year');
    const amountsByYear = new Map(years.map((year) => [year, amountsOf(byYear.get(String(year)) ?? NO_FLOWS)]));
    return { years, partial, amountsByYear };
  }

  /**
   * The figures of the cash flow of a period that other reports reuse. Checks nothing and answers plain values, so
   * it is not listed for IPC.
   * @param period - the inclusive date range, checked by the caller.
   * @param currency - a default currency the caller has checked.
   */
  totals(period: DateRange, currency: string): CashFlowTotals {
    const flows = this.flows({ from: period.from, to: period.to }, currency);
    return { ...amountsOf(flows), unconverted: flows.unconverted };
  }

  /**
   * The flows of a period: one `totals` of each owner.
   * @param period - the inclusive date range, checked by the caller.
   * @param currency - a default currency the caller has checked.
   */
  private flows(period: DateRange, currency: string): Flows {
    return flowsOf({
      incomes: this.incomeReports.totals(period, currency),
      taxFees: this.taxFeeReports.totals(period, currency),
      expenses: this.expenseReports.totals(period, currency),
      investments: this.investmentReports.totals(period, currency),
    });
  }

  /**
   * The flows of a period split by month or by year: one `totalsBy` of each owner.
   * @param period - the inclusive date range, checked by the caller.
   * @param currency - a default currency the caller has checked.
   * @param by - by month or by year.
   * @returns by `YYYY-MM` or `YYYY`, only the months or the years with records.
   */
  private flowsBy(period: DateRange, currency: string, by: TotalsBy): Map<string, Flows> {
    const incomes = this.incomeReports.totalsBy(period, currency, by);
    const taxFees = this.taxFeeReports.totalsBy(period, currency, by);
    const expenses = this.expenseReports.totalsBy(period, currency, by);
    const investments = this.investmentReports.totalsBy(period, currency, by);
    const keys = [...new Set([...incomes.keys(), ...taxFees.keys(), ...expenses.keys(), ...investments.keys()])];
    return new Map(
      keys
        .sort((a, b) => a.localeCompare(b))
        .map((key) => [
          key,
          flowsOf({
            incomes: incomes.get(key),
            taxFees: taxFees.get(key),
            expenses: expenses.get(key),
            investments: investments.get(key),
          }),
        ]),
    );
  }

  /** Checks the options of a report of one period. */
  private periodIssues(options: ReportPeriodOptions): Issue[] {
    return periodReportIssues(options, this.currencies.defaultCodes());
  }
}

/**
 * The flows of the figures of the owners, each record without a rate named once: the incomes and the dividends by
 * the incomes, every tax, commission, and hidden fee by the taxes and fees, the expenses by the expenses, and the
 * trades by the investments.
 */
function flowsOf(owners: {
  incomes?: IncomeTotals;
  taxFees?: TaxFeeTotals;
  expenses?: ExpenseTotals;
  investments?: InvestmentTotals;
}): Flows {
  const { incomes, taxFees, expenses, investments } = owners;
  return {
    gross_income: incomes?.gross ?? 0,
    incomes: incomes?.incomes ?? 0,
    dividends: incomes?.dividends ?? 0,
    taxes: taxFees?.taxes ?? 0,
    fees: taxFees?.fees ?? 0,
    commissions: taxFees?.commissions ?? 0,
    hidden_fees: taxFees?.hidden_fees ?? 0,
    expenses: expenses?.total ?? 0,
    net_invested: investments?.net_invested ?? 0,
    unconverted: mergeUnconverted(
      [
        incomes?.unconverted_records,
        taxFees?.unconverted,
        expenses?.unconverted,
        investments?.unconverted_trades,
      ].filter((part) => part !== undefined),
    ),
  };
}

/** Flows added together. */
function addFlows(list: Flows[]): Flows {
  const sum = { ...NO_FLOWS };
  for (const flows of list) for (const key of FLOW_AMOUNTS) sum[key] += flows[key];
  return { ...sum, unconverted: mergeUnconverted([NO_FLOWS.unconverted, ...list.map((flows) => flows.unconverted)]) };
}

/** Every amount of flows divided by a divisor, such as a number of months. */
function divideFlows(flows: Flows, divisor: number): Flows {
  const divided = { ...flows };
  for (const key of FLOW_AMOUNTS) divided[key] = divide(flows[key], divisor);
  return divided;
}

/**
 * The current year when its period ends before December 31.
 * @param currentPeriod - the period of the current year, possibly missing.
 * @returns the year and the period; `null` for a whole year or without a period.
 */
function partialYear(currentPeriod?: DateRange): { year: number; range: DateRange } | null {
  if (!currentPeriod) return null;
  const year = Number(currentPeriod.to.slice(0, 4));
  return currentPeriod.to < `${year}-12-31`
    ? { year, range: { from: currentPeriod.from, to: currentPeriod.to } }
    : null;
}

/** The figures of the cash flow from its flows. */
function amountsOf(flows: Flows): CashFlowAmounts {
  const net_income = flows.gross_income - flows.taxes - flows.fees;
  const net_savings = net_income - flows.expenses;
  return {
    gross_income: flows.gross_income,
    incomes: flows.incomes,
    dividends: flows.dividends,
    taxes: flows.taxes,
    fees: flows.fees,
    commissions: flows.commissions,
    hidden_fees: flows.hidden_fees,
    net_income,
    expenses: flows.expenses,
    net_savings,
    net_invested: flows.net_invested,
    liquid_cash: net_savings - flows.net_invested,
    savings_rate: ofNetIncome(net_savings, net_income),
  };
}

/**
 * A figure as a percent of a base.
 * @param amount - the figure.
 * @param base - the base.
 * @param signed - whether a figure below zero keeps its percent.
 * @returns `null` when the base is not above 0, or when the figure is not above zero and not `signed`.
 */
function positiveShare(amount: number, base: number, signed = false): number | null {
  if (base <= 0 || (!signed && amount <= 0)) return null;
  return percentage(amount, base);
}

/** The parts of the gross income, largest first, each with its percent of it. */
function breakdownOf(amounts: CashFlowAmounts): CashFlowSummaryReport['breakdown'] {
  return PART_KEYS.map((key) => ({
    key,
    amount: amounts[key],
    percent: positiveShare(amounts[key], amounts.gross_income),
  })).sort((a, b) => b.amount - a.amount);
}

/** A figure as a percent of the net income; `null` when the net income is not above 0. */
function ofNetIncome(amount: number, netIncome: number): number | null {
  return netIncome > 0 ? percentage(amount, netIncome) : null;
}
