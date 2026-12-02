import { change, comparisonIssues, divide, positiveSum, shareOf, shareShift, wholeMonths } from './core';
import type { Change, ComparisonOptions, DateRange, Result, Runway, UnconvertedSummary } from './core';
import type { CapitalReportService, CapitalSlice, CapitalSnapshot } from './capital-reports';
import type { CashFlowPartKey, CashFlowReportService, CashFlowTotals } from './cash-flow-reports';
import type { CurrencyService } from './currencies';
import type { PortfolioWarnings } from './portfolio-valuation';
import type { ComparisonSide } from './expense-reports';

/** A figure of the cash flow that the comparison puts side by side. */
export type CashFlowComparisonKey =
  'gross_income' | 'taxes' | 'fees' | 'expenses' | 'net_invested' | 'net_savings' | 'liquid_cash';

/** The rows of the cash flow comparison, in their order. */
const CASH_FLOW_KEYS: readonly CashFlowComparisonKey[] = [
  'gross_income',
  'taxes',
  'fees',
  'expenses',
  'net_invested',
  'net_savings',
  'liquid_cash',
];

/** One figure of the cash flow of the two sides. */
export type CashFlowComparisonRow = {
  key: CashFlowComparisonKey;
  first: number;
  second: number;
  change: Change;
  /** Of the whole months of each side, per month. */
  first_monthly: number;
  second_monthly: number;
  monthly_change: Change;
};

/** One part of the gross income of the two sides: its share among the parts above zero, and the shift. */
export type CashFlowShareRow = {
  key: CashFlowPartKey;
  first_share: number | null;
  second_share: number | null;
  /** In percentage points; `null` when either share is `null`. */
  share_shift: number | null;
};

/** The parts of the gross income that the shares are of, in their order. */
const SHARE_KEYS: readonly CashFlowPartKey[] = ['expenses', 'taxes', 'fees', 'net_invested', 'liquid_cash'];

export type CashFlowComparison = {
  first: ComparisonSide;
  second: ComparisonSide;
  rows: CashFlowComparisonRow[];
  shares: CashFlowShareRow[];
  /** The records without a rate of each side, counted as 0 and each named once. */
  unconverted: { first: UnconvertedSummary; second: UnconvertedSummary };
};

/** One figure of the capital of the two sides. */
export type CapitalComparisonValue = { first: number; second: number; change: Change };

/** One side of the capital comparison: its period, and the day its capital is of. */
export type CapitalComparisonSide = { period: DateRange; as_of: string };

/** One part of the capital before taxes of the two sides: by type, or a currency. */
export type CapitalComparisonRow = {
  /** `investments`, `banks`, or `cash`; or the code of a currency. */
  key: string;
  name: string;
  first: number;
  second: number;
  change: Change;
  /** Of the capital before taxes, among the parts above zero. */
  first_share: number | null;
  second_share: number | null;
  /** In percentage points; `null` when either share is `null`. */
  share_shift: number | null;
};

/** A runway of the two sides with its change in months; `null` where a side has no runway. */
export type RunwayComparison = { first: Runway | null; second: Runway | null; change_months: number | null };

export type CapitalComparison = {
  first: CapitalComparisonSide;
  second: CapitalComparisonSide;
  net_worth: CapitalComparisonValue;
  liquid_cash: CapitalComparisonValue;
  investments: CapitalComparisonValue;
  taxes_due: CapitalComparisonValue;
  /** Each side at its own spending per month, of the last 12 whole months before its day. */
  runway: { net_worth: RunwayComparison; liquid_cash: RunwayComparison };
  /** The investments, the banks, and the cash before taxes. */
  by_type: CapitalComparisonRow[];
  /**
   * The trading currency of a stock and the original currency of a balance, before taxes: every currency either side
   * holds, largest first by the amounts of both sides together.
   */
  by_currency: CapitalComparisonRow[];
  /** What the portfolio of each side could not work out, of the capital report. */
  warnings: { first: PortfolioWarnings; second: PortfolioWarnings };
  /** The records without a rate of each side, counted as 0. */
  unconverted: { first: UnconvertedSummary; second: UnconvertedSummary };
};

/**
 * Two periods side by side in one default currency: the cash flow and the capital. `first` is the base and `second`
 * the compared one. It reads no view: every figure is of the report that owns it. Reads only.
 */
export class ComparisonReportService {
  constructor(
    private readonly cashFlowReports: CashFlowReportService,
    private readonly capitalReports: CapitalReportService,
    private readonly currencies: CurrencyService,
  ) {}

  /**
   * The cash flow of two periods side by side.
   * @param options - default currency and the two inclusive date ranges.
   */
  cashFlow(options: ComparisonOptions): Result<CashFlowComparison> {
    const issues = comparisonIssues(options, this.currencies.defaultCodes());
    if (issues.length > 0) return { ok: false, issues };
    const first = this.cashFlowSide(options.first, options.currency);
    const second = this.cashFlowSide(options.second, options.currency);
    return {
      ok: true,
      data: {
        first: first.range,
        second: second.range,
        rows: CASH_FLOW_KEYS.map((key) => ({
          key,
          first: first.totals[key],
          second: second.totals[key],
          change: change(first.totals[key], second.totals[key]),
          first_monthly: first.monthly[key],
          second_monthly: second.monthly[key],
          monthly_change: change(first.monthly[key], second.monthly[key]),
        })),
        shares: shareRows(first.totals, second.totals),
        unconverted: { first: first.totals.unconverted, second: second.totals.unconverted },
      },
    };
  }

  /**
   * The capital of two periods side by side, each of the last day of its period.
   * @param options - default currency and the two inclusive date ranges.
   */
  capital(options: ComparisonOptions): Result<CapitalComparison> {
    const issues = comparisonIssues(options, this.currencies.defaultCodes());
    if (issues.length > 0) return { ok: false, issues };
    const side = (range: DateRange) => ({
      period: { from: range.from, to: range.to },
      as_of: range.to,
      capital: this.capitalReports.on(range.to, options.currency),
    });
    const first = side(options.first);
    const second = side(options.second);
    const value = (key: 'net_worth' | 'liquid_cash' | 'investments' | 'taxes_due') =>
      compared(first.capital.totals[key], second.capital.totals[key]);
    return {
      ok: true,
      data: {
        first: { period: first.period, as_of: first.as_of },
        second: { period: second.period, as_of: second.as_of },
        net_worth: value('net_worth'),
        liquid_cash: value('liquid_cash'),
        investments: value('investments'),
        taxes_due: value('taxes_due'),
        runway: {
          net_worth: runwayCompared(first.capital, second.capital, 'net_worth'),
          liquid_cash: runwayCompared(first.capital, second.capital, 'liquid_cash'),
        },
        by_type: sliceRows(first.capital.composition.by_type, second.capital.composition.by_type),
        by_currency: sliceRows(first.capital.composition.by_currency, second.capital.composition.by_currency).sort(
          (a, b) => b.first + b.second - (a.first + a.second) || a.key.localeCompare(b.key),
        ),
        warnings: { first: warningsOf(first.capital), second: warningsOf(second.capital) },
        unconverted: { first: first.capital.unconverted, second: second.capital.unconverted },
      },
    };
  }

  /**
   * The cash flow of one side, of `CashFlowReportService`: of its range, and of its whole months per month.
   * @param range - the range as asked.
   * @param currency - a default currency the caller has checked.
   */
  private cashFlowSide(
    range: DateRange,
    currency: string,
  ): { range: ComparisonSide; totals: CashFlowTotals; monthly: Record<CashFlowComparisonKey, number> } {
    const requested = { from: range.from, to: range.to };
    const whole = wholeMonths(requested);
    const totals = this.cashFlowReports.totals(requested, currency);
    // A side of whole months only is read once.
    const wholeTotals =
      whole.from === requested.from && whole.to === requested.to
        ? totals
        : this.cashFlowReports.totals({ from: whole.from, to: whole.to }, currency);
    const monthly = Object.fromEntries(
      CASH_FLOW_KEYS.map((key) => [key, divide(wholeTotals[key], whole.months)]),
    ) as Record<CashFlowComparisonKey, number>;
    return { range: { ...requested, monthly: whole }, totals, monthly };
  }
}

/**
 * The shares of the parts of the gross income of one side among the parts above zero.
 * @returns in the order of `SHARE_KEYS`; `null` for a part that is not above zero.
 */
function partShares(totals: CashFlowTotals): (number | null)[] {
  const base = positiveSum(SHARE_KEYS.map((key) => totals[key]));
  return SHARE_KEYS.map((key) => (totals[key] > 0 ? shareOf(totals[key], base) : null));
}

/**
 * The shares of the parts of the gross income of the two sides, with their shift.
 * @param first - the cash flow of the first side.
 * @param second - the cash flow of the second side.
 */
function shareRows(first: CashFlowTotals, second: CashFlowTotals): CashFlowShareRow[] {
  const firstShares = partShares(first);
  const secondShares = partShares(second);
  return SHARE_KEYS.map((key, index) => ({
    key,
    first_share: firstShares[index],
    second_share: secondShares[index],
    share_shift: shareShift(firstShares[index], secondShares[index]),
  }));
}

/** A figure of the two sides with its change. */
function compared(first: number, second: number): CapitalComparisonValue {
  return { first, second, change: change(first, second) };
}

/** A runway of the two sides with its change in months. */
function runwayCompared(
  first: CapitalSnapshot,
  second: CapitalSnapshot,
  key: 'net_worth' | 'liquid_cash',
): RunwayComparison {
  const [a, b] = [first.runway[key], second.runway[key]];
  return { first: a, second: b, change_months: a === null || b === null ? null : b.total_months - a.total_months };
}

/**
 * The parts of the capital of the two sides, with their shares of the capital before taxes as the capital report
 * gives them.
 * @param first - the parts of the first side.
 * @param second - the parts of the second side.
 * @returns one row per part either side has, in the order of the first side, then of the second.
 */
function sliceRows(first: CapitalSlice[], second: CapitalSlice[]): CapitalComparisonRow[] {
  const firstByKey = new Map(first.map((slice) => [slice.key, slice]));
  const secondByKey = new Map(second.map((slice) => [slice.key, slice]));
  const keys = [...new Set([...firstByKey.keys(), ...secondByKey.keys()])];
  return keys.map((key) => {
    const [a, b] = [firstByKey.get(key), secondByKey.get(key)];
    const firstAmount = a?.amount ?? 0;
    const secondAmount = b?.amount ?? 0;
    const firstShare = a ? a.percent : 0;
    const secondShare = b ? b.percent : 0;
    return {
      key,
      name: a?.name ?? b?.name ?? key,
      first: firstAmount,
      second: secondAmount,
      change: change(firstAmount, secondAmount),
      first_share: firstShare,
      second_share: secondShare,
      share_shift: shareShift(firstShare, secondShare),
    };
  });
}

/** The warnings of the capital of a side. */
function warningsOf(capital: CapitalSnapshot): PortfolioWarnings {
  return { unconverted: capital.unconverted, oversold: capital.oversold, missing_prices: capital.missing_prices };
}
