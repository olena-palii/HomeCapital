import { change, comparisonIssues, positiveSum, shareOf, shareShift } from './core';
import type { Change, ComparisonOptions, DateRange, Result, Runway, UnconvertedSummary } from './core';
import type { CapitalReportService, CapitalSlice, CapitalSnapshot } from './capital-reports';
import type { CashFlowPartKey, CashFlowReportService, CashFlowTotals } from './cash-flow-reports';
import type { CurrencyService } from './currencies';
import type { PortfolioWarnings } from './portfolio-valuation';

export type CashFlowComparisonKey =
  'gross_income' | 'taxes' | 'fees' | 'expenses' | 'net_invested' | 'net_savings' | 'liquid_cash';

const CASH_FLOW_KEYS: readonly CashFlowComparisonKey[] = [
  'gross_income',
  'taxes',
  'fees',
  'expenses',
  'net_invested',
  'net_savings',
  'liquid_cash',
];

export type CashFlowComparisonRow = {
  key: CashFlowComparisonKey;
  first: number;
  second: number;
  change: Change;
};

export type CashFlowShareRow = {
  key: CashFlowPartKey;
  first_share: number | null;
  second_share: number | null;
  share_shift: number | null;
};

const SHARE_KEYS: readonly CashFlowPartKey[] = ['expenses', 'taxes', 'fees', 'net_invested', 'liquid_cash'];

export type CashFlowComparison = {
  first: DateRange;
  second: DateRange;
  rows: CashFlowComparisonRow[];
  shares: CashFlowShareRow[];
  unconverted: { first: UnconvertedSummary; second: UnconvertedSummary };
};

export type CapitalComparisonValue = { first: number; second: number; change: Change };

export type CapitalComparisonSide = { period: DateRange; as_of: string };

export type CapitalComparisonRow = {
  key: string;
  name: string;
  first: number;
  second: number;
  change: Change;
  first_share: number | null;
  second_share: number | null;
  share_shift: number | null;
};

export type RunwayComparison = { first: Runway | null; second: Runway | null; change_months: number | null };

export type CapitalComparison = {
  first: CapitalComparisonSide;
  second: CapitalComparisonSide;
  net_worth: CapitalComparisonValue;
  liquid_cash: CapitalComparisonValue;
  investments: CapitalComparisonValue;
  taxes_due: CapitalComparisonValue;
  debts: CapitalComparisonValue;
  runway: { net_worth: RunwayComparison; liquid_cash: RunwayComparison };
  by_type: CapitalComparisonRow[];
  by_currency: CapitalComparisonRow[];
  warnings: { first: PortfolioWarnings; second: PortfolioWarnings };
  unconverted: { first: UnconvertedSummary; second: UnconvertedSummary };
};

export class ComparisonReportService {
  constructor(
    private readonly cashFlowReports: CashFlowReportService,
    private readonly capitalReports: CapitalReportService,
    private readonly currencies: CurrencyService,
  ) {}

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
        })),
        shares: shareRows(first.totals, second.totals),
        unconverted: { first: first.totals.unconverted, second: second.totals.unconverted },
      },
    };
  }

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
    const value = (key: 'net_worth' | 'liquid_cash' | 'investments' | 'taxes_due' | 'debts') =>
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
        debts: value('debts'),
        runway: {
          net_worth: runwayCompared(first.capital, second.capital, 'net_worth'),
          liquid_cash: runwayCompared(first.capital, second.capital, 'liquid_cash'),
        },
        by_type: sliceRows(withoutDebts(first.capital), withoutDebts(second.capital)),
        by_currency: sliceRows(first.capital.composition.by_currency, second.capital.composition.by_currency).sort(
          (a, b) => b.first + b.second - (a.first + a.second) || a.key.localeCompare(b.key),
        ),
        warnings: { first: warningsOf(first.capital), second: warningsOf(second.capital) },
        unconverted: { first: first.capital.unconverted, second: second.capital.unconverted },
      },
    };
  }

  private cashFlowSide(range: DateRange, currency: string): { range: DateRange; totals: CashFlowTotals } {
    const requested = { from: range.from, to: range.to };
    return { range: requested, totals: this.cashFlowReports.totals(requested, currency) };
  }
}

function partShares(totals: CashFlowTotals): (number | null)[] {
  const base = positiveSum(SHARE_KEYS.map((key) => totals[key]));
  return SHARE_KEYS.map((key) => (totals[key] > 0 ? shareOf(totals[key], base) : null));
}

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

function compared(first: number, second: number): CapitalComparisonValue {
  return { first, second, change: change(first, second) };
}

function runwayCompared(
  first: CapitalSnapshot,
  second: CapitalSnapshot,
  key: 'net_worth' | 'liquid_cash',
): RunwayComparison {
  const [a, b] = [first.runway[key], second.runway[key]];
  return { first: a, second: b, change_months: a === null || b === null ? null : b.total_months - a.total_months };
}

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

function warningsOf(capital: CapitalSnapshot): PortfolioWarnings {
  return { unconverted: capital.unconverted, oversold: capital.oversold, missing_prices: capital.missing_prices };
}

function withoutDebts(capital: CapitalSnapshot): CapitalSlice[] {
  return capital.composition.by_type.filter((slice) => slice.key !== 'debts');
}
