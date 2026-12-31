import {
  addDays,
  change,
  divide,
  historyIssues,
  mergeUnconverted,
  monthEnd,
  percentage,
  periodReportIssues,
  positiveSum,
  runwayFromMonthly,
  balanceGrowth,
  shareOf,
  trailingWholeMonths,
  yearsInRange,
} from './core';
import type { UnconvertedSummary } from './core';
import type {
  Change,
  DateRange,
  Issue,
  MonthlyDateRange,
  ReportPeriodOptions,
  Result,
  Runway,
  YearRange,
} from './core';
import type { AccountBalance, AccountBalances, AccountBalanceService } from './account-balances';
import type { DebtService } from './debts';
import type { CurrencyService } from './currencies';
import type { ExpenseReportService, TrailingAverage } from './expense-reports';
import type { IncomeReportService } from './income-reports';
import type { InstitutionService } from './institutions';
import type { PortfolioAllTime, PortfolioValuationService, PortfolioWarnings } from './portfolio-valuation';
import type { TaxesDueService } from './taxes-due';

export type CapitalTotals = {
  as_of: string;
  investments: number;
  banks: number;
  cash: number;
  liquid_before_taxes: number;
  taxes_due: number;
  liquid_cash: number;
  debts: number;
  net_worth: number;
};

export type CapitalSlice = { key: string; name: string; amount: number; percent: number | null };

export type RunwayPair = { net_worth: Runway | null; liquid_cash: Runway | null };

export type CapitalSnapshot = PortfolioWarnings & {
  totals: CapitalTotals;
  composition: CapitalComposition;
  monthly_expenses: number;
  runway: RunwayPair;
};

export type CapitalComposition = {
  by_type: CapitalSlice[];
  by_institution: CapitalSlice[];
  by_currency: CapitalSlice[];
};

export type CapitalSummaryReport = PortfolioWarnings & {
  period: DateRange;
  start: CapitalTotals;
  end: CapitalTotals;
  net_worth_change: Change;
  liquid_cash_change: Change;
  investments_change: Change;
  accounts: number;
  stocks: number;
  taxes_due_by_year: { tax_year: number; due: number }[];
  monthly_expenses: number;
  runway: RunwayPair;
  runway_change_months: { net_worth: number | null; liquid_cash: number | null };
  composition: CapitalComposition;
  attribution: {
    start: number;
    cash_flow: number;
    market_gain: number;
    final: number;
    net_invested: number;
  };
};

export type CapitalAccountRow = Pick<
  AccountBalance,
  'account_id' | 'account' | 'account_number' | 'iban' | 'institution_id' | 'institution' | 'kind'
> & {
  currency: string | null;
  amount: number;
  percent: number | null;
  currencies: { currency: string; original_amount: number; amount: number; percent: number | null; date: string }[];
};

export type CapitalAccountsReport = {
  as_of: string;
  rows: CapitalAccountRow[];
  banks: number;
  cash: number;
  total: number;
  taxes_due: number;
  net_total: number;
  unconverted: UnconvertedSummary;
};

export type CapitalMonthlyPoint = {
  month: number;
  investments: number;
  banks: number;
  cash: number;
  total: number;
  change: number | null;
  partial: boolean;
  future: boolean;
};

export type CapitalTimelineReport = {
  period: DateRange;
  taxes_due: number;
  points: CapitalMonthlyPoint[];
};

export type CapitalHistoryOptions = YearRange & {
  currency: string;
  current_period?: DateRange;
};

export type CapitalHistoryPoint = CapitalTotals & {
  year: number;
  net_worth_yoy_percent: number | null;
  monthly_expenses: number;
  runway: RunwayPair;
  partial: boolean;
};

export type RunwayScenario = {
  key: 'minimum' | 'baseline' | 'stress';
  monthly_spend: number;
  passive_coverage_percent: number | null;
  covered: boolean;
  without_passive: RunwayPair;
  with_passive: RunwayPair;
  gain_months: { net_worth: number | null; liquid_cash: number | null };
};

export type RunwayScenariosReport = {
  as_of: string;
  months: MonthlyDateRange;
  net_passive_monthly: number;
  net_worth: number;
  liquid_cash: number;
  scenarios: RunwayScenario[];
};

export type CapitalTrendKey = 'net_worth' | 'investments' | 'liquid_cash' | 'cash';

export type CapitalTrendRow = {
  key: CapitalTrendKey;
  growth_percent: number | null;
  points: { year: number; amount: number; partial: boolean }[];
};

export type CapitalTrendsOptions = CapitalHistoryOptions & { selected_year: number };

export type CapitalTrends = { rows: CapitalTrendRow[] };

const TREND_KEYS: readonly CapitalTrendKey[] = ['net_worth', 'investments', 'liquid_cash', 'cash'];

const STRESS_EXTRA_SPENDING = 0.3;

type DueByTaxYear = Map<number, number>;

type CapitalOfDay = { totals: CapitalTotals; balances: AccountBalances; taxes: { tax_year: number; due: number }[] };

export class CapitalReportService {
  constructor(
    private readonly balances: AccountBalanceService,
    private readonly portfolio: PortfolioValuationService,
    private readonly taxesDue: TaxesDueService,
    private readonly expenseReports: ExpenseReportService,
    private readonly incomeReports: IncomeReportService,
    private readonly institutions: InstitutionService,
    private readonly currencies: CurrencyService,
    private readonly debts: Pick<DebtService, 'owedOn'>,
  ) {}

  summary(options: ReportPeriodOptions): Result<CapitalSummaryReport> {
    const issues = this.periodIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const { currency } = options;
    const period = { from: options.from, to: options.to };
    const before = addDays(period.from, -1);
    const portfolio = this.portfolio.periodSummary(period, currency);
    const [startBalances, endBalances] = this.balances.onDays([before, period.to], currency);
    const dueOncePerTaxYear: DueByTaxYear = new Map();
    const start = this.day(before, portfolio.start.market_value, startBalances, currency, dueOncePerTaxYear);
    const end = this.day(period.to, portfolio.end.market_value, endBalances, currency, dueOncePerTaxYear);
    const [startSpending, monthly_expenses] = this.monthlySpending([before, period.to], currency);
    const snapshot = this.snapshotOf(end, this.portfolio.byBroker(period.to, currency), monthly_expenses, portfolio);
    const startRunway = runwayOf(start.totals, startSpending);
    const { runway } = snapshot;
    return {
      ok: true,
      data: {
        period,
        start: start.totals,
        end: snapshot.totals,
        net_worth_change: change(start.totals.net_worth, end.totals.net_worth),
        liquid_cash_change: change(start.totals.liquid_cash, end.totals.liquid_cash),
        investments_change: change(start.totals.investments, end.totals.investments),
        accounts: accountsWithBalance(endBalances.items).size,
        stocks: portfolio.held.stocks,
        taxes_due_by_year: end.taxes,
        monthly_expenses,
        runway,
        runway_change_months: {
          net_worth: monthsBetween(startRunway.net_worth, runway.net_worth),
          liquid_cash: monthsBetween(startRunway.liquid_cash, runway.liquid_cash),
        },
        composition: snapshot.composition,
        attribution: {
          start: start.totals.net_worth,
          cash_flow:
            end.totals.liquid_cash -
            start.totals.liquid_cash -
            (end.totals.debts - start.totals.debts) +
            portfolio.net_added,
          market_gain: end.totals.investments - start.totals.investments - portfolio.net_added,
          final: end.totals.net_worth,
          net_invested: portfolio.net_added,
        },
        unconverted: snapshot.unconverted,
        oversold: snapshot.oversold,
        missing_prices: snapshot.missing_prices,
      },
    };
  }

  accounts(options: ReportPeriodOptions): Result<CapitalAccountsReport> {
    const issues = this.periodIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const asOf = options.to;
    const [held] = this.balances.onDays([asOf], options.currency);
    const taxes_due = this.taxesOn(asOf, options.currency).reduce((sum, year) => sum + year.due, 0);
    const byAccount = new Map<number, AccountBalance[]>();
    for (const item of held.items) {
      const list = byAccount.get(item.account_id) ?? [];
      list.push(item);
      byAccount.set(item.account_id, list);
    }
    const withBalance = accountsWithBalance(held.items);
    const accountsInBalanceOrder = [...byAccount.values()]
      .filter(([first]) => withBalance.has(first.account_id))
      .map((items) => {
        const amount = items.reduce((sum, item) => sum + item.amount, 0);
        const base = positiveSum(items.map((item) => item.amount));
        const [first] = items;
        return {
          account_id: first.account_id,
          account: first.account,
          account_number: first.account_number,
          iban: first.iban,
          institution_id: first.institution_id,
          institution: first.institution,
          kind: first.kind,
          currency: items.length === 1 ? first.original_currency : null,
          amount,
          currencies: items
            .map((item) => ({
              currency: item.original_currency,
              original_amount: item.original_amount,
              amount: item.amount,
              percent: shareOf(item.amount, base),
              date: item.date,
            }))
            .sort((a, b) => b.amount - a.amount || a.currency.localeCompare(b.currency)),
        };
      });
    const base = positiveSum(accountsInBalanceOrder.map((account) => account.amount));
    const rows = accountsInBalanceOrder
      .map((account) => ({ ...account, percent: shareOf(account.amount, base) }))
      .sort(
        (a, b) =>
          b.amount - a.amount ||
          a.institution.localeCompare(b.institution) ||
          a.institution_id - b.institution_id ||
          a.account.localeCompare(b.account) ||
          a.account_id - b.account_id,
      );
    return {
      ok: true,
      data: {
        as_of: asOf,
        rows,
        banks: held.banks,
        cash: held.cash,
        total: held.total,
        taxes_due,
        net_total: held.total - taxes_due,
        unconverted: held.unconverted,
      },
    };
  }

  monthlyTimeline(options: ReportPeriodOptions): Result<CapitalTimelineReport> {
    const issues = this.periodIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const { currency } = options;
    const period = { from: options.from, to: options.to };
    const year = period.from.slice(0, 4);
    const months = Array.from({ length: 12 }, (_, index) => {
      const start = `${year}-${String(index + 1).padStart(2, '0')}-01`;
      const end = monthEnd(start);
      return { month: index + 1, future: start > period.to, partial: start <= period.to && period.to < end, end };
    });
    const days = months.filter((month) => !month.future).map((month) => (month.partial ? period.to : month.end));
    const values = this.portfolio.totalsOn(days, currency);
    const held = this.balances.onDays(days, currency);
    let previous: number | null = null;
    const points = months.map(({ month, future, partial }, index) => {
      if (future)
        return { month, investments: 0, banks: 0, cash: 0, total: 0, change: null, partial: false, future: true };
      const investments = values[index].market_value;
      const { banks, cash } = held[index];
      const total = investments + banks + cash;
      const change: number | null = previous === null ? null : total - previous;
      previous = total;
      return { month, investments, banks, cash, total, change, partial, future: false };
    });
    const taxes_due = this.taxesOn(period.to, currency).reduce((sum, due) => sum + due.due, 0);
    return { ok: true, data: { period, taxes_due, points } };
  }

  history(options: CapitalHistoryOptions): Result<CapitalHistoryPoint[]> {
    const issues = historyIssues(options, this.currencies.defaultCodes());
    if (issues.length > 0) return { ok: false, issues };
    const { currency } = options;
    const current = options.current_period?.to;
    const partialYear = current !== undefined && current < `${current.slice(0, 4)}-12-31` ? current : null;
    const years = yearsInRange(options).map((year) => {
      const partial = partialYear?.startsWith(`${year}-`) ?? false;
      return { year, partial, day: partial ? (partialYear as string) : `${year}-12-31` };
    });
    const before = `${options.from - 1}-12-31`;
    const days = [before, ...years.map((year) => year.day)];
    const values = this.portfolio.totalsOn(days, currency);
    const held = this.balances.onDays(days, currency);
    const dueOncePerTaxYear: DueByTaxYear = new Map();
    const capital = days.map(
      (day, index) => this.day(day, values[index].market_value, held[index], currency, dueOncePerTaxYear).totals,
    );
    const spending = this.monthlySpending(
      years.map((year) => year.day),
      currency,
    );
    return {
      ok: true,
      data: years.map(({ year, partial }, index) => {
        const totals = capital[index + 1];
        const previous = capital[index].net_worth;
        const monthly_expenses = spending[index];
        return {
          year,
          ...totals,
          net_worth_yoy_percent: previous > 0 ? percentage(totals.net_worth - previous, previous) : null,
          monthly_expenses,
          runway: runwayOf(totals, monthly_expenses),
          partial,
        };
      }),
    };
  }

  trends(options: CapitalTrendsOptions): Result<CapitalTrends> {
    const history = this.history(options);
    if (!history.ok) return history;
    const rows = TREND_KEYS.map((key) => {
      const points = history.data.map((point) => ({
        year: point.year,
        amount: point[key],
        partial: point.partial,
      }));
      return { key, growth_percent: balanceGrowth(points, options.selected_year), points };
    });
    return { ok: true, data: { rows } };
  }

  totals(asOf: string, currency: string): CapitalTotals {
    const [held] = this.balances.onDays([asOf], currency);
    return this.day(asOf, this.portfolio.totalsOn([asOf], currency)[0].market_value, held, currency).totals;
  }

  on(asOf: string, currency: string): CapitalSnapshot {
    const { snapshot, brokers } = this.portfolio.snapshotWithBrokers(asOf, currency);
    const [held] = this.balances.onDays([asOf], currency);
    const [monthly_expenses] = this.monthlySpending([asOf], currency);
    return this.snapshotOf(this.day(asOf, snapshot.market_value, held, currency), brokers, monthly_expenses, snapshot);
  }

  private snapshotOf(
    day: CapitalOfDay,
    brokers: Map<number, PortfolioAllTime>,
    monthly_expenses: number,
    warnings: PortfolioWarnings,
  ): CapitalSnapshot {
    const { totals, balances } = day;
    return {
      totals,
      composition: {
        by_type: withShares([
          { key: 'investments', name: 'Investments', amount: totals.investments },
          { key: 'banks', name: 'Banks', amount: totals.banks },
          { key: 'cash', name: 'Cash', amount: totals.cash },
          ...(totals.debts > 0 ? [{ key: 'debts', name: 'Debts', amount: -totals.debts }] : []),
        ]),
        by_institution: this.byInstitution(brokers, balances),
        by_currency: byCurrency(brokers, balances),
      },
      monthly_expenses,
      runway: runwayOf(totals, monthly_expenses),
      unconverted: mergeUnconverted([warnings.unconverted, balances.unconverted]),
      oversold: warnings.oversold,
      missing_prices: warnings.missing_prices,
    };
  }

  private monthlySpending(days: string[], currency: string): number[] {
    const windows = days.map((day) => trailingWholeMonths(day, 12));
    const byMonth = this.expenseReports.totalsBy(
      { from: windows[0].from, to: windows[windows.length - 1].to },
      currency,
      'month',
    );
    return windows.map((window) => {
      let total = 0;
      for (const [month, totals] of byMonth)
        if (month >= window.from.slice(0, 7) && month <= window.to.slice(0, 7)) total += totals.total;
      return divide(total, window.months);
    });
  }

  runwayScenarios(options: ReportPeriodOptions): Result<RunwayScenariosReport> {
    const issues = this.periodIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const { currency } = options;
    const asOf = options.to;
    const capital = this.totals(asOf, currency);
    const spending = this.spending(asOf, currency);
    const passive = this.incomeReports.totals(spending.period, currency);
    const net_passive_monthly = (passive.passive - passive.passive_expected_tax) / 12;
    const levels = [
      { key: 'minimum' as const, monthly_spend: spending.mandatory_monthly_average },
      { key: 'baseline' as const, monthly_spend: spending.monthly_average },
      { key: 'stress' as const, monthly_spend: spending.monthly_average * (1 + STRESS_EXTRA_SPENDING) },
    ];
    return {
      ok: true,
      data: {
        as_of: asOf,
        months: spending.period,
        net_passive_monthly,
        net_worth: capital.net_worth,
        liquid_cash: capital.liquid_cash,
        scenarios: levels.map(({ key, monthly_spend }) => {
          const covered = monthly_spend > 0 && net_passive_monthly >= monthly_spend;
          const without_passive = runwayOf(capital, monthly_spend);
          const with_passive = covered
            ? { net_worth: null, liquid_cash: null }
            : runwayOf(capital, monthly_spend - net_passive_monthly);
          return {
            key,
            monthly_spend,
            passive_coverage_percent: monthly_spend > 0 ? percentage(net_passive_monthly, monthly_spend) : null,
            covered,
            without_passive,
            with_passive,
            gain_months: {
              net_worth: monthsBetween(without_passive.net_worth, with_passive.net_worth),
              liquid_cash: monthsBetween(without_passive.liquid_cash, with_passive.liquid_cash),
            },
          };
        }),
      },
    };
  }

  private spending(asOf: string, currency: string): TrailingAverage {
    const result = this.expenseReports.trailingMonthlyAverage(asOf, currency);
    if (!result.ok) throw new Error(result.issues.map((issue) => issue.message).join('; '));
    return result.data;
  }

  private byInstitution(brokers: Map<number, PortfolioAllTime>, balances: AccountBalances): CapitalSlice[] {
    const names = new Map(this.institutions.choices().map((institution) => [institution.id, institution.name]));
    const amounts = new Map<number, number>();
    for (const [brokerId, portfolio] of brokers)
      amounts.set(brokerId, (amounts.get(brokerId) ?? 0) + portfolio.market_value);
    for (const item of balances.items)
      amounts.set(item.institution_id, (amounts.get(item.institution_id) ?? 0) + item.amount);
    return sortedNonZeroSlices(
      [...amounts].map(([id, amount]) => ({ key: String(id), name: names.get(id) ?? '', amount })),
    );
  }

  private day(
    day: string,
    investments: number,
    balances: AccountBalances,
    currency: string,
    dueAsked: DueByTaxYear = new Map(),
  ): CapitalOfDay {
    const taxes = this.taxesOn(day, currency, dueAsked);
    const taxes_due = taxes.reduce((sum, year) => sum + year.due, 0);
    const liquid_cash = balances.total - taxes_due;
    const debts = this.debts.owedOn(day, currency);
    return {
      totals: {
        as_of: day,
        investments,
        banks: balances.banks,
        cash: balances.cash,
        liquid_before_taxes: balances.total,
        taxes_due,
        liquid_cash,
        debts,
        net_worth: investments + liquid_cash - debts,
      },
      balances,
      taxes,
    };
  }

  private taxesOn(
    day: string,
    currency: string,
    dueAsked: DueByTaxYear = new Map(),
  ): { tax_year: number; due: number }[] {
    const year = Number(day.slice(0, 4));
    return [year - 1, year]
      .map((tax_year) => {
        if (!dueAsked.has(tax_year)) dueAsked.set(tax_year, this.taxesDue.due(tax_year, currency));
        return { tax_year, due: dueAsked.get(tax_year) ?? 0 };
      })
      .filter((year) => year.due !== 0);
  }

  private periodIssues(options: ReportPeriodOptions): Issue[] {
    return periodReportIssues(options, this.currencies.defaultCodes());
  }
}

function byCurrency(brokers: Map<number, PortfolioAllTime>, balances: AccountBalances): CapitalSlice[] {
  const amounts = new Map<string, number>();
  const add = (currency: string, amount: number) => amounts.set(currency, (amounts.get(currency) ?? 0) + amount);
  for (const portfolio of brokers.values())
    for (const position of portfolio.positions)
      if (position.status === 'open' && position.price_currency !== null)
        add(position.price_currency, position.market_value);
  for (const item of balances.items) add(item.original_currency, item.amount);
  return sortedNonZeroSlices([...amounts].map(([currency, amount]) => ({ key: currency, name: currency, amount })));
}

type CapitalPart = Omit<CapitalSlice, 'percent'>;

function withShares(parts: CapitalPart[]): CapitalSlice[] {
  const base = positiveSum(parts.map((part) => part.amount));
  return parts.map((part) => ({ ...part, percent: shareOf(part.amount, base) }));
}

function sortedNonZeroSlices(parts: CapitalPart[]): CapitalSlice[] {
  return withShares(
    parts.filter((part) => part.amount !== 0).sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name)),
  );
}

function accountsWithBalance(items: AccountBalance[]): Set<number> {
  return new Set(items.filter((item) => item.original_amount !== 0).map((item) => item.account_id));
}

function runwayOf(capital: CapitalTotals, monthlySpend: number): RunwayPair {
  return {
    net_worth: runwayFromMonthly(capital.net_worth, monthlySpend),
    liquid_cash: runwayFromMonthly(capital.liquid_cash, monthlySpend),
  };
}

function monthsBetween(from: Runway | null, to: Runway | null): number | null {
  return from === null || to === null ? null : to.total_months - from.total_months;
}
