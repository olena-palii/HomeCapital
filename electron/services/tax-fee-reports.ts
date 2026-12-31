import { taxTypes } from '@db';
import type { CommissionType, RateMatch, ReadRepository, TaxType } from '@db';
import {
  commissionInstitution,
  divide,
  historyIssues,
  inWholeMonths,
  institutionKey,
  isMonthAligned,
  limitIssues,
  mergeUnconverted,
  monthEnd,
  monthStartsIn,
  percentage,
  periodReportIssues,
  positiveSum,
  previousCalendarYear,
  reportPeriodMeta,
  flowGrowth,
  shareOf,
  summarizeRateQuality,
  totalsKeyOf,
  wholeMonths,
  yearBounds,
  yearsInRange,
  yoyWithRunRate,
} from './core';
import type {
  DateRange,
  FeeInstitution,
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
import type { AccountService } from './accounts';
import type { CommissionListRow } from './commissions';
import type { CurrencyService } from './currencies';
import type { FeeService, TransferHiddenFee } from './fees';
import type { IncomeReportService } from './income-reports';
import type { InstitutionService } from './institutions';
import type { TaxListRow } from './taxes';
import type { TaxesDueService, TaxesDueSummary } from './taxes-due';

export type TaxTypeRow = {
  type: TaxType;
  total: number;
  direct: number;
  withheld: number;
  count: number;
  total_percent: number | null;
  countries: TaxCountryAmount[];
};

export type TaxCountryAmount = {
  country: string | null;
  amount: number;
  percent: number | null;
};

export type FeeTypeKey = CommissionType | 'hidden_fee';

export type FeeTypeRow = {
  type: FeeTypeKey;
  total: number;
  count: number;
  total_percent: number | null;
  institutions: (FeeInstitution & { amount: number; percent: number | null; count: number })[];
};

export type TaxFeeSummaryReport = ReportPeriodMeta &
  YoyMetrics & {
    taxes: number;
    direct_taxes: number;
    withheld_taxes: number;
    withheld_percent: number | null;
    taxes_by_type: TaxTypeRow[];
    commissions: number;
    hidden_fees: number;
    fees: number;
    burden: number;
    taxes_percent: number | null;
    fees_by_type: FeeTypeRow[];
    gross_income: number;
    effective_tax_rate: number | null;
    taxes_due: TaxesDueSummary;
    taxes_monthly_average: number;
    fees_monthly_average: number;
    unconverted: UnconvertedSummary;
    rate_matches: RateMatchCounts;
  };

type TaxPart = Month &
  Rated & {
    type: TaxType;
    withheld: boolean;
    country: string | null;
    amount: number;
    count: number;
  };

export type TaxFeeMonthlyPoint = {
  month: number;
  taxes: number;
  by_tax_type: Record<TaxType, number>;
  direct: number;
  withheld: number;
  commissions: number;
  hidden_fees: number;
  partial: boolean;
  future: boolean;
};

export type TaxFeeTimelineReport = ReportPeriodMeta & {
  average: number;
  points: TaxFeeMonthlyPoint[];
};

export type TaxCountryRow = {
  country: string | null;
  amount: number;
  percent: number | null;
  count: number;
};

export type BankCommissionRow = FeeInstitution & {
  commissions: number;
  hidden_fees: number;
  total: number;
  percent: number | null;
  count: number;
};

export type BankCommissionsReport = {
  period: DateRange;
  whole_months: MonthlyDateRange;
  rows: BankCommissionRow[];
  commissions: number;
  commissions_percent: number | null;
  hidden_fees: number;
  hidden_fees_percent: number | null;
  total: number;
  monthly_average: number;
  hidden_fee_transfers: number;
};

export type TopFeesOptions = ReportPeriodOptions & {
  limit?: number;
};

export type TopFeeRow = {
  id: number;
  date: string;
  description: string | null;
  original_amount: number;
  original_currency: string;
  amount: number;
};

export type TopTaxRow = TopFeeRow & {
  type: TaxType;
  country: string | null;
  withheld: boolean;
};

export type TopCommissionRow = TopFeeRow & FeeInstitution & { type: CommissionType };

export type TopHiddenFeeRow = FeeInstitution & {
  transfer_id: number;
  date: string;
  account_id: number;
  original_amount: number;
  original_currency: string;
  amount: number;
};

export type TaxFeeHistoryOptions = YearRange & {
  currency: string;
  current_period?: DateRange;
};

export type TaxFeeHistoryPoint = {
  year: number;
  taxes: number;
  by_tax_type: Record<TaxType, number>;
  commissions: number;
  hidden_fees: number;
  burden: number;
  gross_income: number;
  effective_tax_rate: number | null;
  yoy_percent: number | null;
  partial: boolean;
  annualized: number | null;
};

export type TaxFeeTrendKey = 'taxes' | `tax:${TaxType}` | 'commissions' | 'hidden_fees';

export type TaxFeeTrendRow = {
  key: TaxFeeTrendKey;
  total: number;
  growth_percent: number | null;
  points: { year: number; amount: number; partial: boolean }[];
};

export type TaxFeeTrendsOptions = TaxFeeHistoryOptions & { selected_year: number };

export type TaxFeeTrends = { rows: TaxFeeTrendRow[] };

export type TaxFeeTotals = {
  taxes: number;
  direct_taxes: number;
  withheld_taxes: number;
  commissions: number;
  hidden_fees: number;
  fees: number;
  unconverted: UnconvertedSummary;
};

const TOP_DEFAULT = 5;

const BANK_TYPES: readonly CommissionType[] = ['banking', 'atm'];

const HIDDEN_FEE = 'hidden_fee' as const;

const HIDDEN_FEE_AMOUNT_WITHOUT_RATE = 0;

type CommissionPart = FeeInstitution &
  Month &
  Rated & {
    type: CommissionType;
    amount: number;
    count: number;
  };

type Month = { year: number; month: number };

type Rated = {
  original_currency: string;
  rate_match: RateMatch;
  all_records: number;
};

type HiddenPart = TransferHiddenFee & FeeInstitution & Month & { count: number };

type Figures = {
  taxes: TaxPart[];
  commissions: CommissionPart[];
  hidden: HiddenPart[];
  unconvertedHidden: UnconvertedSummary;
};

type Totals = {
  taxes: number;
  direct_taxes: number;
  withheld_taxes: number;
  commissions: number;
  hidden_fees: number;
  fees: number;
  burden: number;
};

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

  summary(options: ReportPeriodOptions): Result<TaxFeeSummaryReport> {
    const issues = this.periodIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const meta = reportPeriodMeta(options);
    const figures = this.figures(options.currency, meta.period);
    const totals = totalsOf(figures);
    const whole = totalsOf(figures, (month) => inWholeMonths(monthStart(month), meta.whole_months));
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

  monthlyTimeline(options: ReportPeriodOptions): Result<TaxFeeTimelineReport> {
    const issues = this.periodIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const meta = reportPeriodMeta(options);
    const { period } = meta;
    const figures = this.figures(options.currency, period);
    const year = period.from.slice(0, 4);
    const points = Array.from({ length: 12 }, (_, index) => {
      const month = index + 1;
      const inMonthOfStartYear = (part: Month) => part.year === Number(year) && part.month === month;
      const totals = totalsOf(figures, inMonthOfStartYear);
      const by_tax_type = byTaxType(figures.taxes.filter(inMonthOfStartYear));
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
    const average = divide(
      totalsOf(figures, (month) => inWholeMonths(monthStart(month), meta.whole_months)).burden,
      meta.whole_months.months,
    );
    return { ok: true, data: { ...meta, average, points } };
  }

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

  bankCommissions(options: ReportPeriodOptions): Result<BankCommissionsReport> {
    const issues = this.periodIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const meta = reportPeriodMeta(options);
    const { period } = meta;
    const names = this.institutionNames();
    const bankParts = this.commissionParts(options.currency, period, names).filter((commission) =>
      BANK_TYPES.includes(commission.type),
    );
    const { hidden } = this.hiddenParts(options.currency, period, names);
    const byKey = new Map<string, Omit<BankCommissionRow, 'percent'>>();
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
    for (const part of bankParts) {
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
    const rawRows = [...byKey.values()]
      .filter((row) => row.count > 0 || row.total !== 0)
      .sort((a, b) => b.total - a.total || a.institution.localeCompare(b.institution));
    const base = positiveSum(rawRows.map((row) => row.total));
    const rows: BankCommissionRow[] = rawRows.map((row) => ({ ...row, percent: shareOf(row.total, base) }));
    const commissions = rows.reduce((sum, row) => sum + row.commissions, 0);
    const hidden_fees = rows.reduce((sum, row) => sum + row.hidden_fees, 0);
    const mixBase = positiveSum([commissions, hidden_fees]);
    const keep = (month: Month) => inWholeMonths(monthStart(month), meta.whole_months);
    const wholeTotal =
      bankParts.filter(keep).reduce((sum, part) => sum + part.amount, 0) +
      hidden.filter(keep).reduce((sum, part) => sum + part.amount, 0);
    return {
      ok: true,
      data: {
        period,
        whole_months: meta.whole_months,
        rows,
        commissions,
        commissions_percent: shareOf(commissions, mixBase),
        hidden_fees,
        hidden_fees_percent: shareOf(hidden_fees, mixBase),
        total: commissions + hidden_fees,
        monthly_average: divide(wholeTotal, meta.whole_months.months),
        hidden_fee_transfers: hidden.reduce((sum, part) => sum + part.count, 0),
      },
    };
  }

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
      const partsCoverWholeMonths = isMonthAligned(whole) && whole.from >= yearBounds(options.from).from;
      const wholeBurden = partsCoverWholeMonths
        ? totalsOf(figures, (part) => monthStartsIn(monthStart(part), whole)).burden
        : totalsOf(this.figures(currency, whole)).burden;
      return { ...point, partial: true, annualized: divide(wholeBurden, whole.months) * 12 };
    });
    return { ok: true, data: points };
  }

  trends(options: TaxFeeTrendsOptions): Result<TaxFeeTrends> {
    const issues = historyIssues(options, this.currencies.defaultCodes());
    if (issues.length > 0) return { ok: false, issues };
    const figures = this.figures(options.currency, {
      from: yearBounds(options.from).from,
      to: yearBounds(options.to).to,
    });
    const partial = partialYear(options.current_period)?.year ?? null;
    const years = yearsInRange(options);
    const row = (key: TaxFeeTrendKey, points: TaxFeeTrendRow['points']) => trendRow(key, points, options.selected_year);
    const yearly = years.map((year) => {
      const inYear = (part: Month) => part.year === year;
      const totals = totalsOf(figures, inYear);
      return { year, partial: year === partial, totals, by_tax_type: byTaxType(figures.taxes.filter(inYear)) };
    });
    const presentTaxTypes = new Set<TaxType>();
    for (const part of figures.taxes) if (part.count > 0 || part.amount !== 0) presentTaxTypes.add(part.type);
    const taxTypeRows = [...presentTaxTypes]
      .map((type) =>
        row(
          `tax:${type}`,
          yearly.map(({ year, partial: isPartial, by_tax_type }) => ({
            year,
            amount: by_tax_type[type],
            partial: isPartial,
          })),
        ),
      )
      .sort((a, b) => b.total - a.total || a.key.localeCompare(b.key));
    return {
      ok: true,
      data: {
        rows: [
          row(
            'taxes',
            yearly.map(({ year, partial: isPartial, totals }) => ({ year, amount: totals.taxes, partial: isPartial })),
          ),
          ...taxTypeRows,
          row(
            'commissions',
            yearly.map(({ year, partial: isPartial, totals }) => ({
              year,
              amount: totals.commissions,
              partial: isPartial,
            })),
          ),
          row(
            'hidden_fees',
            yearly.map(({ year, partial: isPartial, totals }) => ({
              year,
              amount: totals.hidden_fees,
              partial: isPartial,
            })),
          ),
        ],
      },
    };
  }

  totals(period: DateRange, currency: string): TaxFeeTotals {
    return taxFeeTotals(this.figures(currency, { from: period.from, to: period.to }));
  }

  totalsBy(period: DateRange, currency: string, by: TotalsBy): Map<string, TaxFeeTotals> {
    const figures = this.figures(currency, { from: period.from, to: period.to });
    const keyOf = (part: Month) => totalsKeyOf(by, part.year, part.month);
    const keys = new Set([...figures.taxes, ...figures.commissions, ...figures.hidden].map(keyOf));
    return new Map(
      [...keys]
        .sort((a, b) => a.localeCompare(b))
        .map((key) => {
          const inKey = (part: Month) => keyOf(part) === key;
          const hidden = figures.hidden.filter(inKey);
          const missing = hidden.filter((part) => part.amount === HIDDEN_FEE_AMOUNT_WITHOUT_RATE);
          return [
            key,
            taxFeeTotals({
              taxes: figures.taxes.filter(inKey),
              commissions: figures.commissions.filter(inKey),
              hidden,
              unconvertedHidden: mergeUnconverted([
                { count: missing.length, currencies: missing.map((part) => part.original_currency) },
              ]),
            }),
          ];
        }),
    );
  }

  private figures(currency: string, period: DateRange): Figures {
    const names = this.institutionNames();
    return {
      taxes: this.taxParts(currency, period),
      commissions: this.commissionParts(currency, period, names),
      ...this.hiddenParts(currency, period, names),
    };
  }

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
        all_records: group.count,
      }));
  }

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
        all_records: group.count,
      }));
  }

  private commissionInstitution(
    names: Map<number, string>,
  ): (commission: Pick<CommissionListRow, 'institution_id' | 'account_id' | 'external'>) => FeeInstitution {
    const institutionOfAccount = this.institutionOfAccount();
    return (commission) => commissionInstitution(commission, names, institutionOfAccount);
  }

  private institutionNames(): Map<number, string> {
    return new Map(this.institutions.choices().map((institution) => [institution.id, institution.name]));
  }

  private institutionOfAccount(): Map<number, number> {
    return new Map(this.accounts.choices().map((account) => [account.id, account.institution_id]));
  }

  private periodIssues(options: ReportPeriodOptions): Issue[] {
    return periodReportIssues(options, this.currencies.defaultCodes());
  }
}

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
    .map(({ row, parts: list }) => {
      const countries = byCountry(list);
      const countryBase = positiveSum(countries.map((c) => c.amount));
      return {
        ...row,
        total_percent: shareOf(row.total, base),
        countries: countries.map(({ country, amount }) => ({ country, amount, percent: shareOf(amount, countryBase) })),
      };
    })
    .sort((a, b) => b.total - a.total || a.type.localeCompare(b.type));
}

function byCountry(parts: TaxPart[]): { country: string | null; amount: number; count: number }[] {
  const byCode = new Map<string | null, { country: string | null; amount: number; count: number }>();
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
    .map(({ row, parts: list }) => {
      const institutions = byInstitution(list);
      const instBase = positiveSum(institutions.map((inst) => inst.amount));
      return {
        ...row,
        total_percent: shareOf(row.total, base),
        institutions: institutions.map((inst) => ({ ...inst, percent: shareOf(inst.amount, instBase) })),
      };
    })
    .sort((a, b) => b.total - a.total || a.type.localeCompare(b.type));
}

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

function taxFeeTotals(figures: Figures): TaxFeeTotals {
  const { taxes, direct_taxes, withheld_taxes, commissions, hidden_fees, fees } = totalsOf(figures);
  return {
    taxes,
    direct_taxes,
    withheld_taxes,
    commissions,
    hidden_fees,
    fees,
    unconverted: rateQuality(figures).unconverted,
  };
}

function monthStart(month: Month): string {
  return `${month.year}-${String(month.month).padStart(2, '0')}-01`;
}

function byTaxType(parts: TaxPart[]): Record<TaxType, number> {
  const totals = Object.fromEntries(taxTypes.map((type) => [type, 0])) as Record<TaxType, number>;
  for (const part of parts) totals[part.type] += part.amount;
  return totals;
}

function partialYear(currentPeriod?: DateRange): { year: number; range: DateRange } | null {
  if (!currentPeriod) return null;
  const year = Number(currentPeriod.to.slice(0, 4));
  return currentPeriod.to < `${year}-12-31` ? { year, range: currentPeriod } : null;
}

function monthOf(date: string): Month {
  return { year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) };
}

function rateQuality(figures: Figures): { unconverted: UnconvertedSummary; rate_matches: RateMatchCounts } {
  const quality = summarizeRateQuality(
    [...figures.taxes, ...figures.commissions].map((part) => ({
      original_currency: part.original_currency,
      rate_match: part.rate_match,
      count: part.all_records,
    })),
  );
  return {
    unconverted: mergeUnconverted([quality.unconverted, figures.unconvertedHidden]),
    rate_matches: quality.rate_matches,
  };
}

function largest<R extends TaxListRow | CommissionListRow>(view: ReadRepository<R>, options: TopFeesOptions): R[] {
  const size = options.limit ?? TOP_DEFAULT;
  const largestFirst = view.list({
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
  return largestFirst.items.filter((row) => (row.amount ?? 0) > 0);
}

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

function trendRow(key: TaxFeeTrendKey, points: TaxFeeTrendRow['points'], selectedYear: number): TaxFeeTrendRow {
  return {
    key,
    total: points.reduce((sum, point) => sum + point.amount, 0),
    growth_percent: flowGrowth(points, selectedYear),
    points,
  };
}
