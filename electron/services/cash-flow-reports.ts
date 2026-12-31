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
  balanceGrowth,
  flowGrowth,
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

export type CashFlowAmounts = {
  gross_income: number;
  incomes: number;
  dividends: number;
  taxes: number;
  fees: number;
  commissions: number;
  hidden_fees: number;
  net_income: number;
  expenses: number;
  net_savings: number;
  net_invested: number;
  liquid_cash: number;
  savings_rate: number | null;
};

export type CashFlowPartKey = 'expenses' | 'net_invested' | 'taxes' | 'fees' | 'liquid_cash';

const PARTS_IN_TIE_ORDER: readonly CashFlowPartKey[] = ['expenses', 'net_invested', 'taxes', 'fees', 'liquid_cash'];

export type CashFlowSummaryReport = ReportPeriodMeta &
  CashFlowAmounts & {
    invested_rate: number | null;
    net_income_percent: number | null;
    net_savings_percent: number | null;
    liquid_cash_percent: number | null;
    net_savings_yoy: YoyMetrics;
    net_invested_yoy: YoyMetrics;
    monthly_average: CashFlowAmounts;
    breakdown: { key: CashFlowPartKey; amount: number; percent: number | null }[];
    unconverted: UnconvertedSummary;
  };

export type CashFlowTotals = CashFlowAmounts & {
  unconverted: UnconvertedSummary;
};

export type CashFlowMonthlyPoint = CashFlowAmounts & {
  month: number;
  partial: boolean;
  future: boolean;
};

export type CashFlowTimelineReport = ReportPeriodMeta & {
  gross_income_average: number;
  net_savings_average: number;
  points: CashFlowMonthlyPoint[];
  totals: CashFlowAmounts;
};

export type CashFlowHistoryOptions = YearRange & {
  currency: string;
  current_period?: DateRange;
};

export type CashFlowHistoryPoint = CashFlowAmounts & {
  year: number;
  net_savings_yoy_percent: number | null;
  partial: boolean;
  gross_income_annualized: number | null;
};

export type CashFlowTrendKey =
  'gross_income' | 'taxes' | 'fees' | 'net_savings' | 'expenses' | 'net_invested' | 'liquid_cash';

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
  growth_percent: number | null;
  points: { year: number; amount: number; partial: boolean }[];
};

export type CashFlowTrendsOptions = CashFlowHistoryOptions & { selected_year: number };

export type CashFlowTrends = { rows: CashFlowTrendRow[] };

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
  unconverted: UnconvertedSummary;
};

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

export class CashFlowReportService {
  constructor(
    private readonly incomeReports: IncomeReportService,
    private readonly taxFeeReports: TaxFeeReportService,
    private readonly expenseReports: ExpenseReportService,
    private readonly investmentReports: InvestmentReportService,
    private readonly currencies: CurrencyService,
  ) {}

  summary(options: ReportPeriodOptions): Result<CashFlowSummaryReport> {
    const issues = this.periodIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const meta = reportPeriodMeta(options);
    const before = previousCalendarYear(meta.period);
    const months = (from: string, to: string) => (key: string) => key >= from.slice(0, 7) && key <= to.slice(0, 7);
    const readsYearBeforeByMonth = startsOnFirstOfMonth(meta.period);
    const read = this.flowsBy(
      readsYearBeforeByMonth ? { from: before.from, to: meta.period.to } : meta.period,
      options.currency,
      'month',
    );
    const byMonth = new Map([...read].filter(([key]) => months(meta.period.from, meta.period.to)(key)));
    const previousFlows = readsYearBeforeByMonth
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
        net_income_percent: share(amounts.net_income, amounts.gross_income),
        net_savings_percent: share(amounts.net_savings, amounts.gross_income),
        liquid_cash_percent: share(amounts.liquid_cash, amounts.net_savings),
        net_savings_yoy: yoy('net_savings'),
        net_invested_yoy: yoy('net_invested'),
        monthly_average: amountsOf(divideFlows(whole, meta.whole_months.months)),
        breakdown: breakdownOf(amounts),
        unconverted: flows.unconverted,
      },
    };
  }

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

  trends(options: CashFlowTrendsOptions): Result<CashFlowTrends> {
    const issues = historyIssues(options, this.currencies.defaultCodes());
    if (issues.length > 0) return { ok: false, issues };
    const { years, partial, amountsByYear } = this.yearlyAmounts(options);
    const rows: CashFlowTrendRow[] = TREND_KEYS.map((key) => {
      const points = years.map((year) => ({
        year,
        amount: amountsByYear.get(year)![key],
        partial: partial?.year === year,
      }));
      const growth = key === 'liquid_cash' ? balanceGrowth : flowGrowth;
      return { key, growth_percent: growth(points, options.selected_year), points };
    });
    return { ok: true, data: { rows } };
  }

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
    const byYear = partial
      ? new Map([
          ...this.flowsBy({ from: range.from, to: partial.range.to }, currency, 'year'),
          ...this.flowsOfYearsAfter(partial.year, options.to, range.to, currency),
        ])
      : this.flowsBy(range, currency, 'year');
    const amountsByYear = new Map(years.map((year) => [year, amountsOf(byYear.get(String(year)) ?? NO_FLOWS)]));
    return { years, partial, amountsByYear };
  }

  private flowsOfYearsAfter(
    currentYear: number,
    lastYear: number,
    lastDay: string,
    currency: string,
  ): Map<string, Flows> {
    if (currentYear >= lastYear) return new Map();
    return this.flowsBy({ from: yearBounds(currentYear + 1).from, to: lastDay }, currency, 'year');
  }

  totals(period: DateRange, currency: string): CashFlowTotals {
    const flows = this.flows({ from: period.from, to: period.to }, currency);
    return { ...amountsOf(flows), unconverted: flows.unconverted };
  }

  private flows(period: DateRange, currency: string): Flows {
    return flowsOf({
      incomes: this.incomeReports.totals(period, currency),
      taxFees: this.taxFeeReports.totals(period, currency),
      expenses: this.expenseReports.totals(period, currency),
      investments: this.investmentReports.totals(period, currency),
    });
  }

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

  private periodIssues(options: ReportPeriodOptions): Issue[] {
    return periodReportIssues(options, this.currencies.defaultCodes());
  }
}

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

function addFlows(list: Flows[]): Flows {
  const sum = { ...NO_FLOWS };
  for (const flows of list) for (const key of FLOW_AMOUNTS) sum[key] += flows[key];
  return { ...sum, unconverted: mergeUnconverted([NO_FLOWS.unconverted, ...list.map((flows) => flows.unconverted)]) };
}

function divideFlows(flows: Flows, divisor: number): Flows {
  const divided = { ...flows };
  for (const key of FLOW_AMOUNTS) divided[key] = divide(flows[key], divisor);
  return divided;
}

function partialYear(currentPeriod?: DateRange): { year: number; range: DateRange } | null {
  if (!currentPeriod) return null;
  const year = Number(currentPeriod.to.slice(0, 4));
  return currentPeriod.to < `${year}-12-31`
    ? { year, range: { from: currentPeriod.from, to: currentPeriod.to } }
    : null;
}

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

function share(amount: number, base: number): number | null {
  if (base <= 0) return null;
  return percentage(amount, base);
}

function positiveShare(amount: number, base: number): number | null {
  if (amount <= 0) return null;
  return share(amount, base);
}

function startsOnFirstOfMonth(period: DateRange): boolean {
  return period.from.endsWith('-01');
}

function breakdownOf(amounts: CashFlowAmounts): CashFlowSummaryReport['breakdown'] {
  return PARTS_IN_TIE_ORDER.map((key) => ({
    key,
    amount: amounts[key],
    percent: positiveShare(amounts[key], amounts.gross_income),
  })).sort((a, b) => b.amount - a.amount);
}

function ofNetIncome(amount: number, netIncome: number): number | null {
  return netIncome > 0 ? percentage(amount, netIncome) : null;
}
