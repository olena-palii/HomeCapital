import { taxTypes } from '@db';
import type { CommissionType, RateMatch, ReadRepository, TaxType } from '@db';
import {
  divide,
  historyIssues,
  limitIssues,
  monthEnd,
  percentage,
  periodReportIssues,
  previousCalendarYear,
  reportPeriodMeta,
  shareOf,
  summarizeRateQuality,
  wholeMonths,
  yearBounds,
  yearsInRange,
  yoyWithRunRate,
} from './core';
import type {
  DateRange,
  Issue,
  RateMatchCounts,
  ReportPeriodMeta,
  ReportPeriodOptions,
  Result,
  UnconvertedSummary,
  YearRange,
  YoyMetrics,
} from './core';
import type { AccountService } from './accounts';
import type { CommissionListRow } from './commissions';
import type { CurrencyService } from './currencies';
import type { FeeService, TransferHiddenFee } from './fees';
import type { IncomeReportService } from './income-reports';
import type { InstitutionService } from './institutions';
import type { TaxListRow } from './taxes';
import type { TaxesDueService, TaxesDueSummary } from './taxes-due';

/** The taxes of one type in a period. */
export type TaxTypeRow = {
  type: TaxType;
  total: number;
  /** The taxes not withheld from a payment. */
  direct: number;
  /** The taxes withheld from a payment, External ones included. */
  withheld: number;
  /** The taxes with a rate into the report currency. */
  count: number;
  /** The share of the type among the types above zero; `null` for a type below zero. */
  total_percent: number | null;
  /** Largest first, then by code; `null` for the taxes without a country, last among equals. */
  countries: TaxCountryAmount[];
};

/** The taxes of one country, `null` for those without a country. */
export type TaxCountryAmount = { country: string | null; amount: number };

/** A type of fee: the type of a commission, or `hidden_fee` for the hidden fees of transfers. */
export type FeeTypeKey = CommissionType | 'hidden_fee';

/**
 * Who took a fee: an institution, `External` for an External commission without one, or `Unknown`
 * (`institution_id: null` for both).
 */
export type FeeInstitution = { institution_id: number | null; institution: string; external: boolean };

/** The fees of one type in a period. */
export type FeeTypeRow = {
  type: FeeTypeKey;
  total: number;
  /** The commissions with a rate into the report currency, or the transfers with a hidden fee. */
  count: number;
  /** The share of the type among the types above zero; `null` for a type below zero. */
  total_percent: number | null;
  /** Largest first, then by name. */
  institutions: (FeeInstitution & { amount: number; count: number })[];
};

export type TaxFeeSummaryReport = ReportPeriodMeta &
  YoyMetrics & {
    taxes: number;
    direct_taxes: number;
    withheld_taxes: number;
    /** The share of the withheld taxes of the taxes; `null` when the taxes are not above 0. */
    withheld_percent: number | null;
    /** Largest first, then by name; a type with nothing in the period is left out. */
    taxes_by_type: TaxTypeRow[];
    commissions: number;
    /** The hidden fees of the transfers received in the period. */
    hidden_fees: number;
    /** The commissions and the hidden fees. */
    fees: number;
    /** The taxes and the fees. */
    burden: number;
    /** The share of the taxes of the burden; `null` when the burden is not above 0. */
    taxes_percent: number | null;
    /** Largest first, then by name; a type with nothing in the period is left out. */
    fees_by_type: FeeTypeRow[];
    /** The gross income of the period: the incomes and the dividends as whole amounts. */
    gross_income: number;
    /** The taxes against the gross income; `null` when the gross is not above 0. */
    effective_tax_rate: number | null;
    /** The taxes due of the tax year of `period.from`. */
    taxes_due: TaxesDueSummary;
    /** The taxes of the whole months of the period per month. */
    taxes_monthly_average: number;
    /** The fees of the whole months of the period per month. */
    fees_monthly_average: number;
    /** The taxes, the commissions, and the hidden fees without a rate into the report currency, counted as 0. */
    unconverted: UnconvertedSummary;
    /** How the taxes and the commissions were converted. */
    rate_matches: RateMatchCounts;
  };

/** The taxes of one type, withheld or not, in one country, month, and year, as the database sums them. */
type TaxPart = Month &
  Rated & {
    type: TaxType;
    /** Set for a tax withheld from a payment, and for an External tax. */
    withheld: boolean;
    country: string | null;
    amount: number;
    count: number;
  };

/** Who took an External commission without an institution. */
const EXTERNAL = 'External';

/** Who took a commission without an institution, an account, or being External. */
const UNKNOWN = 'Unknown';

/** The taxes and the fees of one month of a timeline. */
export type TaxFeeMonthlyPoint = {
  /** 1..12 */
  month: number;
  taxes: number;
  by_tax_type: Record<TaxType, number>;
  direct: number;
  withheld: number;
  commissions: number;
  hidden_fees: number;
  /** Whether the period ends inside the month before its last day. */
  partial: boolean;
  /** Whether the month starts after the period. */
  future: boolean;
};

export type TaxFeeTimelineReport = ReportPeriodMeta & {
  /** The burden of the whole months per month. */
  average: number;
  /** Always 12 months, January first. */
  points: TaxFeeMonthlyPoint[];
};

/** The taxes of one country of a period; `country: null` for the taxes without a country. */
export type TaxCountryRow = {
  country: string | null;
  amount: number;
  /** The share among the countries above zero; `null` for a country below zero. */
  percent: number | null;
  /** The taxes with a rate. */
  count: number;
};

/** The bank commissions of one institution: the commissions of the types `banking` and `atm`, and the hidden fees. */
export type BankCommissionRow = FeeInstitution & {
  commissions: number;
  hidden_fees: number;
  total: number;
  /** The commissions with a rate and the transfers with a hidden fee. */
  count: number;
};

export type BankCommissionsReport = {
  period: DateRange;
  /** Largest total first, then by name. */
  rows: BankCommissionRow[];
  commissions: number;
  hidden_fees: number;
  total: number;
  /** The transfers with a hidden fee with a rate. */
  hidden_fee_transfers: number;
};

/** The options of a list of the largest fees. */
export type TopFeesOptions = ReportPeriodOptions & {
  /** How many, from 1 to 50; 5 by default. */
  limit?: number;
};

/** One of the largest taxes or commissions. */
export type TopFeeRow = {
  id: number;
  date: string;
  description: string | null;
  /** As recorded. */
  original_amount: number;
  original_currency: string;
  amount: number;
};

/** One of the largest taxes. */
export type TopTaxRow = TopFeeRow & {
  type: TaxType;
  country: string | null;
  /** Withheld from a payment, or External. */
  withheld: boolean;
};

/** One of the largest commissions. */
export type TopCommissionRow = TopFeeRow & FeeInstitution & { type: CommissionType };

/** One of the largest hidden fees of transfers. */
export type TopHiddenFeeRow = FeeInstitution & {
  transfer_id: number;
  /** The received date. */
  date: string;
  /** The account that received. */
  account_id: number;
  /** In the received currency. */
  original_amount: number;
  original_currency: string;
  amount: number;
};

/** The options of a report over years. */
export type TaxFeeHistoryOptions = YearRange & {
  currency: string;
  /** The period of the current year, for the run-rate of a partial year. */
  current_period?: DateRange;
};

/** The taxes and the fees of one year. */
export type TaxFeeHistoryPoint = {
  year: number;
  taxes: number;
  by_tax_type: Record<TaxType, number>;
  commissions: number;
  hidden_fees: number;
  burden: number;
  /** The gross of `IncomeReportService` for the year. */
  gross_income: number;
  /** The taxes against the gross income; `null` when the gross is not above 0. */
  effective_tax_rate: number | null;
  /** The change of the burden against the year before when that is above 0; otherwise `null`. */
  yoy_percent: number | null;
  /** Whether `current_period` is in this year and ends before December 31. */
  partial: boolean;
  /** The run-rate of the burden of a partial year; otherwise `null`. */
  annualized: number | null;
};

/** The figures of the taxes and the fees of a period that other reports reuse. */
export type TaxFeeTotals = {
  taxes: number;
  direct_taxes: number;
  withheld_taxes: number;
  commissions: number;
  hidden_fees: number;
  fees: number;
  unconverted: UnconvertedSummary;
};

/** How many of the largest fees a list gives by default. */
const TOP_DEFAULT = 5;

/** The types of the commissions of banks. */
const BANK_TYPES: readonly CommissionType[] = ['banking', 'atm'];

/** The type of the hidden fees of transfers. */
const HIDDEN_FEE = 'hidden_fee' as const;

/** The commissions of one type, as the database sums them. */
type CommissionPart = FeeInstitution &
  Month &
  Rated & {
    type: CommissionType;
    amount: number;
    count: number;
  };

/** A month of a year: what the database groups by. */
type Month = { year: number; /** 1..12 */ month: number };

/** How the records of a group were converted. */
type Rated = {
  original_currency: string;
  rate_match: RateMatch;
  /** Every record, with a rate or not. */ records: number;
};

/** The hidden fee of one transfer with its institution and month. */
type HiddenPart = TransferHiddenFee & FeeInstitution & Month & { count: number };

/** The taxes, the commissions, and the hidden fees of a period. */
type Figures = {
  taxes: TaxPart[];
  commissions: CommissionPart[];
  hidden: HiddenPart[];
  /** The hidden fees without a rate. */
  unconvertedHidden: UnconvertedSummary;
};

/** The totals of the taxes and the fees. */
type Totals = {
  taxes: number;
  direct_taxes: number;
  withheld_taxes: number;
  commissions: number;
  hidden_fees: number;
  fees: number;
  burden: number;
};

/** Reports over the taxes, the commissions, and the hidden fees of transfers in one default currency. Reads only. */
export class TaxFeeReportService {
  constructor(
    private readonly taxes: ReadRepository<TaxListRow>,
    private readonly commissions: ReadRepository<CommissionListRow>,
    private readonly currencies: CurrencyService,
    private readonly fees: FeeService,
    private readonly institutions: InstitutionService,
    private readonly accounts: AccountService,
    private readonly incomeReports: IncomeReportService,
    private readonly taxesDue: TaxesDueService,
  ) {}

  /**
   * The taxes and the fees of a period.
   * @param options - default currency and the inclusive date range.
   */
  summary(options: ReportPeriodOptions): Result<TaxFeeSummaryReport> {
    const issues = this.periodIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const meta = reportPeriodMeta(options);
    const figures = this.figures(options.currency, meta.period);
    const totals = totalsOf(figures);
    const whole = totalsOf(figures, inWholeMonths(meta));
    const months = meta.whole_months.months;
    const yoy = yoyWithRunRate({
      total: totals.burden,
      wholeTotal: whole.burden,
      wholeMonths: months,
      isPartial: meta.is_partial,
      previousYearTotal: totalsOf(this.figures(options.currency, previousCalendarYear(meta.period))).burden,
    });
    const gross_income = this.incomeReports.totals(meta.period, options.currency).gross;
    return {
      ok: true,
      data: {
        ...meta,
        ...yoy,
        ...totals,
        withheld_percent: totals.taxes > 0 ? percentage(totals.withheld_taxes, totals.taxes) : null,
        taxes_percent: totals.burden > 0 ? percentage(totals.taxes, totals.burden) : null,
        gross_income,
        effective_tax_rate: gross_income > 0 ? percentage(totals.taxes, gross_income) : null,
        taxes_monthly_average: divide(whole.taxes, months),
        fees_monthly_average: divide(whole.fees, months),
        taxes_by_type: taxTypeRows(figures.taxes),
        fees_by_type: feeTypeRows(figures),
        taxes_due: this.taxesDue.forTaxYear(Number(meta.period.from.slice(0, 4)), options.currency),
        ...rateQuality(figures),
      },
    };
  }

  /**
   * The taxes and the fees of a period month by month, over the 12 months of the year it starts in.
   * @param options - default currency and the inclusive date range.
   */
  monthlyTimeline(options: ReportPeriodOptions): Result<TaxFeeTimelineReport> {
    const issues = this.periodIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const meta = reportPeriodMeta(options);
    const { period } = meta;
    const figures = this.figures(options.currency, period);
    const year = period.from.slice(0, 4);
    const points = Array.from({ length: 12 }, (_, index) => {
      const month = index + 1;
      // Only the months of the year the period starts in: a later year is not on the timeline.
      const inMonth = (part: Month) => part.year === Number(year) && part.month === month;
      const totals = totalsOf(figures, inMonth);
      const by_tax_type = byTaxType(figures.taxes.filter(inMonth));
      const start = `${year}-${String(month).padStart(2, '0')}-01`;
      const future = start > period.to;
      return {
        month,
        taxes: totals.taxes,
        by_tax_type,
        direct: totals.direct_taxes,
        withheld: totals.withheld_taxes,
        commissions: totals.commissions,
        hidden_fees: totals.hidden_fees,
        partial: !future && period.to < monthEnd(start),
        future,
      };
    });
    const average = divide(totalsOf(figures, inWholeMonths(meta)).burden, meta.whole_months.months);
    return { ok: true, data: { ...meta, average, points } };
  }

  /**
   * The taxes of a period per country.
   * @param options - default currency and the inclusive date range.
   * @returns the countries largest first, then by code, the taxes without a country last among equals.
   */
  taxesByCountry(options: ReportPeriodOptions): Result<TaxCountryRow[]> {
    const issues = this.periodIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const countries = byCountry(this.taxParts(options.currency, { from: options.from, to: options.to }));
    const base = positiveSum(countries.map((row) => row.amount));
    return {
      ok: true,
      data: countries.map(({ country, amount, count }) => ({ country, amount, percent: shareOf(amount, base), count })),
    };
  }

  /**
   * The bank commissions of a period per institution: the commissions of the types `banking` and `atm`, whatever
   * the investment flag, and the hidden fees of transfers.
   * @param options - default currency and the inclusive date range.
   */
  bankCommissions(options: ReportPeriodOptions): Result<BankCommissionsReport> {
    const issues = this.periodIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const period = { from: options.from, to: options.to };
    const names = this.institutionNames();
    const commissionParts = this.commissionParts(options.currency, period, names);
    const { hidden } = this.hiddenParts(options.currency, period, names);
    const byKey = new Map<string, BankCommissionRow>();
    const rowOf = (part: FeeInstitution) => {
      const row = byKey.get(institutionKey(part)) ?? {
        institution_id: part.institution_id,
        institution: part.institution,
        external: part.external,
        commissions: 0,
        hidden_fees: 0,
        total: 0,
        count: 0,
      };
      byKey.set(institutionKey(part), row);
      return row;
    };
    for (const part of commissionParts.filter((commission) => BANK_TYPES.includes(commission.type))) {
      const row = rowOf(part);
      row.commissions += part.amount;
      row.total += part.amount;
      row.count += part.count;
    }
    for (const part of hidden) {
      const row = rowOf(part);
      row.hidden_fees += part.amount;
      row.total += part.amount;
      row.count += part.count;
    }
    const rows = [...byKey.values()]
      .filter((row) => row.count > 0 || row.total !== 0)
      .sort((a, b) => b.total - a.total || a.institution.localeCompare(b.institution));
    const commissions = rows.reduce((sum, row) => sum + row.commissions, 0);
    const hidden_fees = rows.reduce((sum, row) => sum + row.hidden_fees, 0);
    return {
      ok: true,
      data: {
        period,
        rows,
        commissions,
        hidden_fees,
        total: commissions + hidden_fees,
        hidden_fee_transfers: hidden.reduce((sum, part) => sum + part.count, 0),
      },
    };
  }

  /**
   * The largest taxes of a period.
   * @param options - default currency, the inclusive date range, and `limit`, 5 by default.
   * @returns the taxes above 0 with a rate, largest first, then the latest, then by id, the last added first.
   */
  topTaxes(options: TopFeesOptions): Result<TopTaxRow[]> {
    const issues = [...this.periodIssues(options), ...limitIssues(options.limit)];
    if (issues.length > 0) return { ok: false, issues };
    const rows = largest(this.taxes, options).map((row) => ({
      ...topFeeRow(row),
      type: row.type,
      country: row.country,
      withheld: row.withheld || row.external,
    }));
    return { ok: true, data: rows };
  }

  /**
   * The largest commissions of a period; the hidden fees are not commissions.
   * @param options - default currency, the inclusive date range, and `limit`, 5 by default.
   * @returns the commissions above 0 with a rate, largest first, then the latest, then by id, the last added first.
   */
  topCommissions(options: TopFeesOptions): Result<TopCommissionRow[]> {
    const issues = [...this.periodIssues(options), ...limitIssues(options.limit)];
    if (issues.length > 0) return { ok: false, issues };
    const institutionOf = this.commissionInstitution(this.institutionNames());
    const rows = largest(this.commissions, options).map((row) => ({
      ...topFeeRow(row),
      ...institutionOf(row),
      type: row.type,
    }));
    return { ok: true, data: rows };
  }

  /**
   * The transfers received in a period with the largest hidden fees.
   * @param options - default currency, the inclusive date range, and `limit`, 5 by default.
   * @returns the hidden fees with a rate, largest first, then the latest, then by transfer, the last added first.
   */
  topHiddenFees(options: TopFeesOptions): Result<TopHiddenFeeRow[]> {
    const issues = [...this.periodIssues(options), ...limitIssues(options.limit)];
    if (issues.length > 0) return { ok: false, issues };
    const period = { from: options.from, to: options.to };
    const rows = this.hiddenParts(options.currency, period, this.institutionNames())
      .hidden.filter((item) => item.amount > 0)
      .sort((a, b) => b.amount - a.amount || b.date.localeCompare(a.date) || b.transfer_id - a.transfer_id)
      .slice(0, options.limit ?? TOP_DEFAULT)
      .map((item) => ({
        transfer_id: item.transfer_id,
        date: item.date,
        account_id: item.account_id,
        institution_id: item.institution_id,
        institution: item.institution,
        external: item.external,
        original_amount: item.original_amount,
        original_currency: item.original_currency,
        amount: item.amount,
      }));
    return { ok: true, data: rows };
  }

  /**
   * The taxes and the fees of every year of a range. The taxes and the commissions are summed by the database, and
   * the hidden fees of the range are read once.
   * @param options - default currency, the inclusive range of years, and optionally the period of the current year.
   * @returns one point per year, oldest first.
   */
  history(options: TaxFeeHistoryOptions): Result<TaxFeeHistoryPoint[]> {
    const issues = historyIssues(options, this.currencies.defaultCodes());
    if (issues.length > 0) return { ok: false, issues };
    const { currency } = options;
    const figures = this.figures(currency, { from: yearBounds(options.from).from, to: yearBounds(options.to).to });
    const incomes = this.incomeReports.history({ currency, from: options.from, to: options.to });
    const grossOf = new Map(incomes.ok ? incomes.data.map((point) => [point.year, point.total]) : []);
    const partial = partialYear(options.current_period);
    let previous: number | null = null;
    const points = yearsInRange(options).map((year) => {
      const inYear = (part: Month) => part.year === year;
      const totals = totalsOf(figures, inYear);
      const by_tax_type = byTaxType(figures.taxes.filter(inYear));
      const gross_income = grossOf.get(year) ?? 0;
      const yoy_percent = previous !== null && previous > 0 ? percentage(totals.burden - previous, previous) : null;
      previous = totals.burden;
      const point = {
        year,
        taxes: totals.taxes,
        by_tax_type,
        commissions: totals.commissions,
        hidden_fees: totals.hidden_fees,
        burden: totals.burden,
        gross_income,
        effective_tax_rate: gross_income > 0 ? percentage(totals.taxes, gross_income) : null,
        yoy_percent,
      };
      if (partial?.year !== year) return { ...point, partial: false, annualized: null };
      const whole = wholeMonths(partial.range);
      // The figures are summed by month over the range: a period without a whole month, or whose whole months start
      // before the range, is read for its own days.
      const wholeBurden =
        isMonthAligned(whole) && whole.from >= yearBounds(options.from).from
          ? totalsOf(figures, (part) => inMonths(part, whole)).burden
          : totalsOf(this.figures(currency, whole)).burden;
      return { ...point, partial: true, annualized: divide(wholeBurden, whole.months) * 12 };
    });
    return { ok: true, data: points };
  }

  /**
   * The figures of the taxes and the fees of a period that other reports reuse: the one place they are worked out.
   * Checks nothing and answers plain values, so it is not listed for IPC.
   * @param period - the inclusive date range, checked by the caller.
   * @param currency - a default currency the caller has checked.
   */
  totals(period: DateRange, currency: string): TaxFeeTotals {
    const figures = this.figures(currency, { from: period.from, to: period.to });
    const { taxes, direct_taxes, withheld_taxes, commissions, hidden_fees, fees } = totalsOf(figures);
    const { unconverted } = rateQuality(figures);
    return { taxes, direct_taxes, withheld_taxes, commissions, hidden_fees, fees, unconverted };
  }

  /**
   * The taxes, the commissions, and the hidden fees of a period.
   * @param currency - a default currency the caller has checked.
   * @param period - the days of the taxes and the commissions, and the received dates of the transfers.
   */
  private figures(currency: string, period: DateRange): Figures {
    const names = this.institutionNames();
    return {
      taxes: this.taxParts(currency, period),
      commissions: this.commissionParts(currency, period, names),
      ...this.hiddenParts(currency, period, names),
    };
  }

  /**
   * The hidden fees of the transfers received in a period, of `FeeService`, with their institution and month.
   * @param currency - a default currency the caller has checked.
   * @param period - the received dates.
   * @param names - the name of every institution by id.
   */
  private hiddenParts(
    currency: string,
    period: DateRange,
    names: Map<number, string>,
  ): Pick<Figures, 'hidden' | 'unconvertedHidden'> {
    const hidden = this.fees.transferHiddenFees(period, currency);
    return {
      hidden: hidden.items.map((item) => ({
        ...item,
        ...monthOf(item.date),
        institution: names.get(item.institution_id) ?? '',
        external: false,
        count: item.amount !== 0 ? 1 : 0,
      })),
      unconvertedHidden: hidden.unconverted,
    };
  }

  /**
   * The taxes of a period summed by the database.
   * @param currency - a default currency the caller has checked.
   * @param period - the days of the taxes.
   */
  private taxParts(currency: string, period: DateRange): TaxPart[] {
    return this.taxes
      .sum({
        filter: { currency },
        ranges: [{ column: 'date', gte: period.from, lte: period.to }],
        column: 'amount',
        groupBy: ['type', 'withheld', 'external', 'country', 'original_currency', 'rate_match'],
        yearOf: 'date',
        monthOf: 'date',
      })
      .map((group) => ({
        type: group.type,
        withheld: Boolean(group.withheld) || Boolean(group.external),
        country: group.country,
        year: group.year ?? 0,
        month: group.month ?? 0,
        amount: group.sum ?? 0,
        count: group.filled,
        original_currency: group.original_currency,
        rate_match: group.rate_match,
        records: group.count,
      }));
  }

  /**
   * The commissions of a period summed by the database.
   * @param currency - a default currency the caller has checked.
   * @param period - the days of the commissions.
   * @param names - the name of every institution by id.
   */
  private commissionParts(currency: string, period: DateRange, names: Map<number, string>): CommissionPart[] {
    const institutionOf = this.commissionInstitution(names);
    return this.commissions
      .sum({
        filter: { currency },
        ranges: [{ column: 'date', gte: period.from, lte: period.to }],
        column: 'amount',
        groupBy: ['type', 'institution_id', 'account_id', 'external', 'original_currency', 'rate_match'],
        yearOf: 'date',
        monthOf: 'date',
      })
      .map((group) => ({
        ...institutionOf(group),
        type: group.type,
        year: group.year ?? 0,
        month: group.month ?? 0,
        amount: group.sum ?? 0,
        count: group.filled,
        original_currency: group.original_currency,
        rate_match: group.rate_match,
        records: group.count,
      }));
  }

  /**
   * What tells who took a commission: its institution, else the institution of its account, else `External` for an
   * External commission, else `Unknown`.
   * @param names - the name of every institution by id.
   */
  private commissionInstitution(
    names: Map<number, string>,
  ): (commission: Pick<CommissionListRow, 'institution_id' | 'account_id' | 'external'>) => FeeInstitution {
    const institutionOfAccount = this.institutionOfAccount();
    return (commission) => {
      const id =
        commission.institution_id ??
        (commission.account_id === null ? null : (institutionOfAccount.get(commission.account_id) ?? null));
      if (id !== null) return { institution_id: id, institution: names.get(id) ?? '', external: false };
      if (commission.external) return { institution_id: null, institution: EXTERNAL, external: true };
      return { institution_id: null, institution: UNKNOWN, external: false };
    };
  }

  /** The name of every institution by id. */
  private institutionNames(): Map<number, string> {
    return new Map(this.institutions.choices().map((institution) => [institution.id, institution.name]));
  }

  /** The institution of every account by id. */
  private institutionOfAccount(): Map<number, number> {
    return new Map(this.accounts.choices().map((account) => [account.id, account.institution_id]));
  }

  /** Checks the options of a report of one period. */
  private periodIssues(options: ReportPeriodOptions): Issue[] {
    return periodReportIssues(options, this.currencies.defaultCodes());
  }
}

/** The sum of the amounts above zero: what a share is counted among. */
function positiveSum(amounts: number[]): number {
  return amounts.reduce((sum, amount) => sum + Math.max(0, amount), 0);
}

/**
 * The taxes by type.
 * @param parts - the taxes of a period.
 * @returns the types with a tax with a rate or an amount, largest first, then by name, each with its countries.
 */
function taxTypeRows(parts: TaxPart[]): TaxTypeRow[] {
  const byType = new Map<TaxType, { row: Omit<TaxTypeRow, 'total_percent' | 'countries'>; parts: TaxPart[] }>();
  for (const part of parts) {
    const entry = byType.get(part.type) ?? {
      row: { type: part.type, total: 0, direct: 0, withheld: 0, count: 0 },
      parts: [],
    };
    entry.row.total += part.amount;
    if (part.withheld) entry.row.withheld += part.amount;
    else entry.row.direct += part.amount;
    entry.row.count += part.count;
    entry.parts.push(part);
    byType.set(part.type, entry);
  }
  const kept = [...byType.values()].filter(({ row }) => row.count > 0 || row.total !== 0);
  const base = positiveSum(kept.map(({ row }) => row.total));
  return kept
    .map(({ row, parts: list }) => ({
      ...row,
      total_percent: shareOf(row.total, base),
      countries: byCountry(list).map(({ country, amount }) => ({ country, amount })),
    }))
    .sort((a, b) => b.total - a.total || a.type.localeCompare(b.type));
}

/**
 * The taxes by country.
 * @param parts - the taxes.
 * @returns the countries with a tax with a rate or an amount, largest first, then by code, no country last among
 * equals.
 */
function byCountry(parts: TaxPart[]): (TaxCountryAmount & { count: number })[] {
  const byCode = new Map<string | null, TaxCountryAmount & { count: number }>();
  for (const part of parts) {
    const entry = byCode.get(part.country) ?? { country: part.country, amount: 0, count: 0 };
    entry.amount += part.amount;
    entry.count += part.count;
    byCode.set(part.country, entry);
  }
  return [...byCode.values()]
    .filter((entry) => entry.count > 0 || entry.amount !== 0)
    .sort(
      (a, b) =>
        b.amount - a.amount ||
        Number(a.country === null) - Number(b.country === null) ||
        (a.country ?? '').localeCompare(b.country ?? ''),
    );
}

/**
 * The fees by type.
 * @param figures - the commissions and the hidden fees of a period.
 * @returns the types with a fee with a rate or an amount, largest first, then by name.
 */
function feeTypeRows(figures: Figures): FeeTypeRow[] {
  const parts: (FeeInstitution & { type: FeeTypeKey; amount: number; count: number })[] = [
    ...figures.commissions,
    ...figures.hidden.map((item) => ({ ...item, type: HIDDEN_FEE })),
  ];
  const byType = new Map<
    FeeTypeKey,
    { row: Omit<FeeTypeRow, 'total_percent' | 'institutions'>; parts: typeof parts }
  >();
  for (const part of parts) {
    const entry = byType.get(part.type) ?? { row: { type: part.type, total: 0, count: 0 }, parts: [] };
    entry.row.total += part.amount;
    entry.row.count += part.count;
    entry.parts.push(part);
    byType.set(part.type, entry);
  }
  const kept = [...byType.values()].filter(({ row }) => row.count > 0 || row.total !== 0);
  const base = positiveSum(kept.map(({ row }) => row.total));
  return kept
    .map(({ row, parts: list }) => ({
      ...row,
      total_percent: shareOf(row.total, base),
      institutions: byInstitution(list),
    }))
    .sort((a, b) => b.total - a.total || a.type.localeCompare(b.type));
}

/**
 * The fees by institution.
 * @param parts - the fees.
 * @returns the institutions with a fee with a rate or an amount, largest first, then by name.
 */
function byInstitution(
  parts: (FeeInstitution & { amount: number; count: number })[],
): (FeeInstitution & { amount: number; count: number })[] {
  const byKey = new Map<string, FeeInstitution & { amount: number; count: number }>();
  for (const part of parts) {
    const key = institutionKey(part);
    const entry = byKey.get(key) ?? {
      institution_id: part.institution_id,
      institution: part.institution,
      external: part.external,
      amount: 0,
      count: 0,
    };
    entry.amount += part.amount;
    entry.count += part.count;
    byKey.set(key, entry);
  }
  return [...byKey.values()]
    .filter((entry) => entry.count > 0 || entry.amount !== 0)
    .sort((a, b) => b.amount - a.amount || a.institution.localeCompare(b.institution));
}

/** What tells institutions apart: the id, or `External` and `Unknown`. */
function institutionKey(institution: FeeInstitution): string {
  return institution.institution_id === null ? institution.institution : String(institution.institution_id);
}

/**
 * The totals of the taxes and the fees.
 * @param figures - the taxes, the commissions, and the hidden fees of a period.
 * @param keep - the months to count; every month by default.
 */
function totalsOf(figures: Figures, keep: (month: Month) => boolean = () => true): Totals {
  const sum = (parts: (Month & { amount: number })[]) =>
    parts.filter(keep).reduce((total, part) => total + part.amount, 0);
  const taxes = sum(figures.taxes);
  const withheld_taxes = sum(figures.taxes.filter((part) => part.withheld));
  const commissions = sum(figures.commissions);
  const hidden_fees = sum(figures.hidden);
  const fees = commissions + hidden_fees;
  return {
    taxes,
    direct_taxes: taxes - withheld_taxes,
    withheld_taxes,
    commissions,
    hidden_fees,
    fees,
    burden: taxes + fees,
  };
}

/**
 * Which months are whole months of a period.
 * @param meta - the period with its whole months.
 * @returns every month when the period has no whole month, as its whole months are then the period itself.
 */
function inWholeMonths(meta: ReportPeriodMeta): (month: Month) => boolean {
  const whole = meta.whole_months;
  if (!isMonthAligned(whole)) return () => true;
  return (month) => inMonths(month, whole);
}

/** Whether a range starts on the first day of a month and ends on the last day of one. */
function isMonthAligned(range: DateRange): boolean {
  return range.from.endsWith('-01') && range.to === monthEnd(range.to);
}

/** Whether a month starts inside a range. */
function inMonths(month: Month, range: DateRange): boolean {
  const start = `${month.year}-${String(month.month).padStart(2, '0')}-01`;
  return start >= range.from && start <= range.to;
}

/** The taxes by type, every type given. */
function byTaxType(parts: TaxPart[]): Record<TaxType, number> {
  const totals = Object.fromEntries(taxTypes.map((type) => [type, 0])) as Record<TaxType, number>;
  for (const part of parts) totals[part.type] += part.amount;
  return totals;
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

/** The year and the month of a day. */
function monthOf(date: string): Month {
  return { year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) };
}

/**
 * The rate quality of the figures of a period.
 * @param figures - the taxes, the commissions, and the hidden fees.
 * @returns those without a rate, hidden fees included, and how the taxes and the commissions were converted.
 */
function rateQuality(figures: Figures): { unconverted: UnconvertedSummary; rate_matches: RateMatchCounts } {
  const quality = summarizeRateQuality(
    [...figures.taxes, ...figures.commissions].map((part) => ({
      original_currency: part.original_currency,
      rate_match: part.rate_match,
      count: part.records,
    })),
  );
  return {
    unconverted: mergeUnconverted([quality.unconverted, figures.unconvertedHidden]),
    rate_matches: quality.rate_matches,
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
 * The largest records of a period, read a page at a time by the database.
 * @param view - the taxes or the commissions.
 * @param options - default currency, the inclusive date range, and `limit`.
 * @returns the records above 0 with a rate, largest first, then the latest, then by id, the last added first.
 */
function largest<R extends TaxListRow | CommissionListRow>(view: ReadRepository<R>, options: TopFeesOptions): R[] {
  const size = options.limit ?? TOP_DEFAULT;
  const page = view.list({
    filter: { currency: options.currency } as Partial<R>,
    ranges: [{ column: 'date', gte: options.from, lte: options.to }],
    notNull: ['amount'],
    sort: [
      { column: 'amount', order: 'desc' },
      { column: 'date', order: 'desc' },
      { column: 'id', order: 'desc' },
    ],
    page: 1,
    size,
  });
  // Largest first: a return or a refund comes only after every record above 0.
  return page.items.filter((row) => (row.amount ?? 0) > 0);
}

/** What every row of a list of the largest fees shows. */
function topFeeRow(row: TaxListRow | CommissionListRow): TopFeeRow {
  return {
    id: row.id,
    date: row.date,
    description: row.description,
    original_amount: row.original_amount,
    original_currency: row.original_currency,
    amount: row.amount ?? 0,
  };
}
