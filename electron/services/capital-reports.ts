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
  seriesGrowth,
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

/** The capital on a day. */
export type CapitalTotals = {
  as_of: string;
  /** The market value of the portfolio, of `PortfolioValuationService`. */
  investments: number;
  /** The accounts of every institution but Cash, of `AccountBalanceService`. */
  banks: number;
  /** The accounts of the institution Cash, of `AccountBalanceService`. */
  cash: number;
  /** `banks + cash`. */
  liquid_before_taxes: number;
  /** Of the tax year of the day and of the tax year before it, of `TaxesDueService`. */
  taxes_due: number;
  /** `liquid_before_taxes - taxes_due`, with its sign. */
  liquid_cash: number;
  /** What the Borrowed debts open on the day are still owed, of `DebtService`; a Lent debt adds nothing. */
  debts: number;
  /** `investments + liquid_cash - debts`, with its sign. */
  net_worth: number;
};

/** One part of the capital before taxes, with its share among the parts above zero. */
export type CapitalSlice = { key: string; name: string; amount: number; percent: number | null };

/** How long the net worth and the liquid cash last; each `null` without expenses. */
export type RunwayPair = { net_worth: Runway | null; liquid_cash: Runway | null };

/** The capital on a day with its composition and its runway, that other reports reuse. */
export type CapitalSnapshot = PortfolioWarnings & {
  totals: CapitalTotals;
  /** The capital before taxes: the taxes due belong to no part. */
  composition: CapitalComposition;
  /** The average spending per month of the last 12 whole months before the day. */
  monthly_expenses: number;
  runway: RunwayPair;
};

/** The capital before taxes of a day by its parts. */
export type CapitalComposition = {
  /** The investments, the banks, and the cash. */
  by_type: CapitalSlice[];
  /** A broker with its portfolio and its money; Cash as one; largest first. */
  by_institution: CapitalSlice[];
  /** The trading currency of a stock, the original currency of a balance; largest first. */
  by_currency: CapitalSlice[];
};

export type CapitalSummaryReport = PortfolioWarnings & {
  period: DateRange;
  /** On the day before the period. */
  start: CapitalTotals;
  /** On the last day of the period. */
  end: CapitalTotals;
  net_worth_change: Change;
  liquid_cash_change: Change;
  investments_change: Change;
  /** The accounts with a balance on the last day. */
  accounts: number;
  /** The stocks held on the last day. */
  stocks: number;
  /** Only the tax years with something due on the last day, oldest first. */
  taxes_due_by_year: { tax_year: number; due: number }[];
  /** The average spending per month of the last 12 whole months before the last day. */
  monthly_expenses: number;
  runway: RunwayPair;
  /** The change of the runway against the start, in months; `null` when either has none. */
  runway_change_months: { net_worth: number | null; liquid_cash: number | null };
  /** The capital before taxes on the last day: the taxes due belong to no part. */
  composition: CapitalComposition;
  /** `start + cash_flow + market_gain = final`, of the net worth. */
  attribution: {
    start: number;
    /**
     * The change of the liquid cash less the change of the debts, plus the net invested: the money the period
     * brought, wherever it went.
     */
    cash_flow: number;
    /** The change of the market value of the portfolio less the net invested. */
    market_gain: number;
    final: number;
    /** The buys less the sells of the period, of `PortfolioValuationService`. */
    net_invested: number;
  };
};

/** An account with a balance on a day. */
export type CapitalAccountRow = Pick<
  AccountBalance,
  'account_id' | 'account' | 'account_number' | 'iban' | 'institution_id' | 'institution' | 'kind'
> & {
  /** The original currency of the balance; `null` when the account holds several currencies. */
  currency: string | null;
  amount: number;
  /** Of the accounts above zero. */
  percent: number | null;
  /** Largest first, each with its percent of the account. */
  currencies: { currency: string; original_amount: number; amount: number; percent: number | null; date: string }[];
};

export type CapitalAccountsReport = {
  as_of: string;
  /** Largest first. */
  rows: CapitalAccountRow[];
  banks: number;
  cash: number;
  total: number;
  taxes_due: number;
  /** `total - taxes_due`, with its sign. */
  net_total: number;
  unconverted: UnconvertedSummary;
};

/** The capital before taxes on the last day of a month. */
export type CapitalMonthlyPoint = {
  /** 1..12 */
  month: number;
  investments: number;
  banks: number;
  cash: number;
  /** Before taxes. */
  total: number;
  /** Against the month before; `null` for January and a month still to come. */
  change: number | null;
  /** Whether the period ends inside the month before its last day: the month is of the last day of the period. */
  partial: boolean;
  /** Whether the month starts after the period: all its values are 0. */
  future: boolean;
};

export type CapitalTimelineReport = {
  period: DateRange;
  /** On the last day of the period; they belong to no month. */
  taxes_due: number;
  /** Always 12 months, January first, of the year the period starts in. */
  points: CapitalMonthlyPoint[];
};

/** The options of a report over years. */
export type CapitalHistoryOptions = YearRange & {
  currency: string;
  /** The period of the current year: the capital of that year is of its last day. */
  current_period?: DateRange;
};

/** The capital of one year: of its last day. */
export type CapitalHistoryPoint = CapitalTotals & {
  year: number;
  /** The change of the net worth against the year before when that is above 0; otherwise `null`. */
  net_worth_yoy_percent: number | null;
  /** The average spending per month of the last 12 whole months before the day. */
  monthly_expenses: number;
  runway: RunwayPair;
  /** Whether `current_period` is in this year and ends before December 31. */
  partial: boolean;
};

/** A level of monthly spending and how long the capital lasts at it. */
export type RunwayScenario = {
  /** `minimum`: the mandatory expenses only; `baseline`: all expenses; `stress`: all expenses plus 30%. */
  key: 'minimum' | 'baseline' | 'stress';
  monthly_spend: number;
  /** The net passive income per month as a percent of the spending; `null` when the spending is not above 0. */
  passive_coverage_percent: number | null;
  /** Whether the passive income covers the spending: the runway with it has no end. */
  covered: boolean;
  without_passive: RunwayPair;
  /** At the spending less the net passive income; `null` in each when covered. */
  with_passive: RunwayPair;
  /** The months the passive income adds; `null` when either runway is `null`. */
  gain_months: { net_worth: number | null; liquid_cash: number | null };
};

export type RunwayScenariosReport = {
  as_of: string;
  /** The last 12 whole months before `as_of`. */
  months: MonthlyDateRange;
  /** The passive income of the months less its expected tax, divided by 12. */
  net_passive_monthly: number;
  net_worth: number;
  liquid_cash: number;
  scenarios: RunwayScenario[];
};

export type CapitalTrendKey = 'net_worth' | 'investments' | 'liquid_cash' | 'cash';

export type CapitalTrendRow = {
  key: CapitalTrendKey;
  /** From the first whole year above 0 to the latest whole year; `null` without two such years. */
  growth_percent: number | null;
  /** One point per year of the range, oldest first: the capital of the last day of the year. */
  points: { year: number; amount: number; partial: boolean }[];
};

/** In the order of the keys above. */
export type CapitalTrends = { rows: CapitalTrendRow[] };

const TREND_KEYS: readonly CapitalTrendKey[] = ['net_worth', 'investments', 'liquid_cash', 'cash'];

/** The part of the spending that the stress scenario adds. */
const STRESS = 0.3;

/** What the portfolio, the balances, and the taxes due give for a day. */
type Day = { totals: CapitalTotals; balances: AccountBalances; taxes: { tax_year: number; due: number }[] };

/**
 * The capital in one default currency: the portfolio, the money in accounts, and cash, less the taxes still due. It
 * works out nothing of a figure it puts together: each is of the service that owns it. Reads only.
 */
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

  /**
   * The capital on the last day of a period and at its start, with the change of each part.
   * @param options - default currency and the inclusive date range.
   */
  summary(options: ReportPeriodOptions): Result<CapitalSummaryReport> {
    const issues = this.periodIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const { currency } = options;
    const period = { from: options.from, to: options.to };
    const before = addDays(period.from, -1);
    const portfolio = this.portfolio.periodSummary(period, currency);
    const [startBalances, endBalances] = this.balances.onDays([before, period.to], currency);
    // The day before a period of January 1 is in the tax year before: each tax year is asked once.
    const taxYears = new Map<number, number>();
    const start = this.day(before, portfolio.start.market_value, startBalances, currency, taxYears);
    const end = this.day(period.to, portfolio.end.market_value, endBalances, currency, taxYears);
    const [startSpending, monthly_expenses] = this.monthlySpending([before, period.to], currency);
    // The end is the snapshot of the last day, from what the period already read.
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
        accounts: heldAccounts(endBalances.items).size,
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

  /**
   * The accounts with a balance on the last day of a period, with the totals of the banks and of the cash, the taxes
   * due, and the total after them.
   * @param options - default currency and the inclusive date range.
   */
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
    // An account that holds 0 in every currency has no balance.
    const withBalance = heldAccounts(held.items);
    const accounts = [...byAccount.values()]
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
    const base = positiveSum(accounts.map((account) => account.amount));
    // The items come by institution and account: a stable sort keeps that order among equal amounts.
    const rows = accounts
      .map((account) => ({ ...account, percent: shareOf(account.amount, base) }))
      .sort((a, b) => b.amount - a.amount);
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

  /**
   * The capital before taxes month by month, over the 12 months of the year a period starts in.
   * @param options - default currency and the inclusive date range.
   */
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

  /**
   * The capital of every year of a range.
   * @param options - default currency, the inclusive range of years, and optionally the period of the current year.
   * @returns one point per year, oldest first: of December 31, the year of `current_period` of its last day.
   */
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
    // Each tax year is asked once: the due of a tax year is the same on every day.
    const taxYears = new Map<number, number>();
    const capital = days.map(
      (day, index) => this.day(day, values[index].market_value, held[index], currency, taxYears).totals,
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

  /**
   * The years of `history` per line, with the growth across whole years.
   * @param options - default currency, the inclusive range of years, and optionally the period of the current year.
   */
  trends(options: CapitalHistoryOptions): Result<CapitalTrends> {
    const history = this.history(options);
    if (!history.ok) return history;
    const rows = TREND_KEYS.map((key) => {
      const points = history.data.map((point) => ({
        year: point.year,
        amount: point[key],
        partial: point.partial,
      }));
      return { key, growth_percent: seriesGrowth(points.filter((point) => !point.partial)), points };
    });
    return { ok: true, data: { rows } };
  }

  /**
   * The capital on a day that other reports reuse. Checks nothing and answers plain values, so it is not listed for
   * IPC.
   * @param asOf - the day, checked by the caller.
   * @param currency - a default currency the caller has checked.
   */
  totals(asOf: string, currency: string): CapitalTotals {
    const [held] = this.balances.onDays([asOf], currency);
    return this.day(asOf, this.portfolio.totalsOn([asOf], currency)[0].market_value, held, currency).totals;
  }

  /**
   * The capital on a day with its composition and its runway, that other reports reuse. Checks nothing and answers
   * plain values, so it is not listed for IPC.
   * @param asOf - the day, checked by the caller.
   * @param currency - a default currency the caller has checked.
   */
  on(asOf: string, currency: string): CapitalSnapshot {
    const { snapshot, brokers } = this.portfolio.snapshotWithBrokers(asOf, currency);
    const [held] = this.balances.onDays([asOf], currency);
    const [monthly_expenses] = this.monthlySpending([asOf], currency);
    return this.snapshotOf(this.day(asOf, snapshot.market_value, held, currency), brokers, monthly_expenses, snapshot);
  }

  /**
   * The snapshot of a day from what was read for it.
   * @param day - the capital of the day with its balances.
   * @param brokers - the portfolio of each broker on the day.
   * @param monthly_expenses - the average spending per month of the last 12 whole months before the day.
   * @param warnings - the warnings of the portfolio on the day.
   */
  private snapshotOf(
    day: Day,
    brokers: Map<number, PortfolioAllTime>,
    monthly_expenses: number,
    warnings: PortfolioWarnings,
  ): CapitalSnapshot {
    const { totals, balances } = day;
    return {
      totals,
      composition: {
        by_type: slices(
          [
            { key: 'investments', name: 'Investments', amount: totals.investments },
            { key: 'banks', name: 'Banks', amount: totals.banks },
            { key: 'cash', name: 'Cash', amount: totals.cash },
            // What is owed takes off the capital: a part only while something is.
            ...(totals.debts > 0 ? [{ key: 'debts', name: 'Debts', amount: -totals.debts }] : []),
          ],
          false,
        ),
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

  /**
   * The average spending per month of the last 12 whole months before each of several days, from one read of the
   * expenses by month of `ExpenseReportService`.
   * @param days - the days, oldest first.
   * @param currency - a default currency the caller has checked.
   */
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

  /**
   * How long the capital of the last day of a period lasts at three levels of spending, without the net passive
   * income and with it.
   * @param options - default currency and the inclusive date range.
   */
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
      { key: 'stress' as const, monthly_spend: spending.monthly_average * (1 + STRESS) },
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

  /**
   * The spending of the last 12 whole months before a day, of `ExpenseReportService`.
   * @param asOf - the day.
   * @param currency - a default currency the caller has checked.
   */
  private spending(asOf: string, currency: string): TrailingAverage {
    const result = this.expenseReports.trailingMonthlyAverage(asOf, currency);
    if (!result.ok) throw new Error(result.issues.map((issue) => issue.message).join('; '));
    return result.data;
  }

  /**
   * The capital before taxes of a day by institution: the portfolio of a broker with its money.
   * @param brokers - the portfolio of each broker on the day.
   * @param balances - the balances of the day.
   */
  private byInstitution(brokers: Map<number, PortfolioAllTime>, balances: AccountBalances): CapitalSlice[] {
    const names = new Map(this.institutions.choices().map((institution) => [institution.id, institution.name]));
    const amounts = new Map<number, number>();
    for (const [brokerId, portfolio] of brokers)
      amounts.set(brokerId, (amounts.get(brokerId) ?? 0) + portfolio.market_value);
    for (const item of balances.items)
      amounts.set(item.institution_id, (amounts.get(item.institution_id) ?? 0) + item.amount);
    return slices([...amounts].map(([id, amount]) => ({ key: String(id), name: names.get(id) ?? '', amount })));
  }

  /**
   * The capital of a day from the market value of the portfolio and the balances of that day.
   * @param day - the day.
   * @param investments - the market value of the portfolio on the day.
   * @param balances - the balances of the day.
   * @param currency - a default currency the caller has checked.
   * @param taxYears - the due of the tax years already asked, by tax year.
   */
  private day(
    day: string,
    investments: number,
    balances: AccountBalances,
    currency: string,
    taxYears = new Map<number, number>(),
  ): Day {
    const taxes = this.taxesOn(day, currency, taxYears);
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

  /**
   * The taxes due on a day: of its tax year and of the tax year before, a settled year due nothing.
   * @param taxYears - the due of the tax years already asked, by tax year; takes those it asks.
   * @returns the tax years with something due, oldest first.
   */
  private taxesOn(
    day: string,
    currency: string,
    taxYears = new Map<number, number>(),
  ): { tax_year: number; due: number }[] {
    const year = Number(day.slice(0, 4));
    return [year - 1, year]
      .map((tax_year) => {
        if (!taxYears.has(tax_year)) taxYears.set(tax_year, this.taxesDue.due(tax_year, currency));
        return { tax_year, due: taxYears.get(tax_year) ?? 0 };
      })
      .filter((year) => year.due !== 0);
  }

  /** Checks the options of a report of one period. */
  private periodIssues(options: ReportPeriodOptions): Issue[] {
    return periodReportIssues(options, this.currencies.defaultCodes());
  }
}

/**
 * The capital before taxes of a day by currency: the stocks by their trading currency, the balances by their
 * original currency.
 * @param brokers - the portfolio of each broker on the day.
 * @param balances - the balances of the day.
 */
function byCurrency(brokers: Map<number, PortfolioAllTime>, balances: AccountBalances): CapitalSlice[] {
  const amounts = new Map<string, number>();
  const add = (currency: string, amount: number) => amounts.set(currency, (amounts.get(currency) ?? 0) + amount);
  for (const portfolio of brokers.values())
    for (const position of portfolio.positions)
      if (position.status === 'open' && position.price_currency !== null)
        add(position.price_currency, position.market_value);
  for (const item of balances.items) add(item.original_currency, item.amount);
  return slices([...amounts].map(([currency, amount]) => ({ key: currency, name: currency, amount })));
}

/**
 * The parts of the capital with their shares among the parts above zero.
 * @param parts - the parts.
 * @param sorted - whether to leave out the parts of 0 and give the largest first, then by name.
 */
function slices(parts: Omit<CapitalSlice, 'percent'>[], sorted = true): CapitalSlice[] {
  const kept = sorted
    ? parts.filter((part) => part.amount !== 0).sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name))
    : parts;
  const base = positiveSum(kept.map((part) => part.amount));
  return kept.map((part) => ({ ...part, percent: shareOf(part.amount, base) }));
}

/**
 * The accounts with a balance: those that hold something other than 0 in an original currency.
 * @param items - the balances of a day.
 * @returns their ids.
 */
function heldAccounts(items: AccountBalance[]): Set<number> {
  return new Set(items.filter((item) => item.original_amount !== 0).map((item) => item.account_id));
}

/** How long the net worth and the liquid cash of a day last at a monthly spending. */
function runwayOf(capital: CapitalTotals, monthlySpend: number): RunwayPair {
  return {
    net_worth: runwayFromMonthly(capital.net_worth, monthlySpend),
    liquid_cash: runwayFromMonthly(capital.liquid_cash, monthlySpend),
  };
}

/** The months from one runway to another; `null` when either is `null`. */
function monthsBetween(from: Runway | null, to: Runway | null): number | null {
  return from === null || to === null ? null : to.total_months - from.total_months;
}
