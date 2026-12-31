import { addDays, historyIssues, monthEnd, balanceGrowth, percentage, periodReportIssues, yearsInRange } from './core';
import type {
  DateRange,
  Issue,
  RateLookup,
  YearRange,
  ReportPeriodOptions,
  Result,
  StoredRates,
  UnconvertedSummary,
} from './core';
import type { CurrencyService } from './currencies';
import { restOn } from './debts';
import type { DebtDirection, DebtLedger, DebtLedgerRepayment, DebtService, DebtStatus } from './debts';

export type DebtSides<T> = { borrowed: T; lent: T };

export type DebtProgress = {
  owed: number;
  repaid: number;
  left: number;
  from_before: number;
  new: number;
  repaid_percent: number | null;
};

export type DebtCostRow = {
  count: number;
  amount: number;
  to_repay: number;
  difference: number;
  percent: number | null;
};

export type DebtCostLine = {
  id: number;
  name: string;
  amount: number;
  to_repay: number;
  difference: number;
  percent: number | null;
};

export type DebtSpotlight = {
  closed: DebtSides<DebtCostRow>;
  open: DebtSides<DebtCostRow & { debts: DebtCostLine[] }>;
};

export type DebtSummaryReport = {
  period: DateRange;
  you_owe: number;
  owed_to_you: number;
  progress: DebtSides<DebtProgress>;
  spotlight: DebtSpotlight;
  has_lent: boolean;
  unconverted: UnconvertedSummary;
};

export type DebtFlow = {
  rest: number;
  new: number;
  repaid: number;
};

export type DebtTimelinePoint = {
  month: number;
  borrowed: DebtFlow;
  lent: DebtFlow;
  partial: boolean;
  future: boolean;
};

export type DebtTimelineReport = {
  period: DateRange;
  points: DebtTimelinePoint[];
  unconverted: UnconvertedSummary;
};

export type DebtListRow = {
  id: number;
  name: string;
  direction: DebtDirection;
  currency: string;
  amount: number;
  to_repay: number;
  repaid: number;
  rest: number;
  progress: number;
  deadline: string | null;
  status: DebtStatus;
  closed_on: string | null;
  difference: number | null;
};

export type DebtListReport = { period: DateRange; rows: DebtListRow[]; unconverted: UnconvertedSummary };

export type DebtHistoryOptions = YearRange & {
  currency: string;
  current_period?: DateRange;
};

export type DebtYearFlow = DebtFlow & {
  difference: number;
};

export type DebtHistoryPoint = {
  year: number;
  partial: boolean;
  borrowed: DebtYearFlow;
  lent: DebtYearFlow;
};

export type DebtTrendKey = 'you_owe' | 'borrowed' | 'owed_to_you' | 'lent';

export type DebtTrendRow = {
  key: DebtTrendKey;
  growth_percent: number | null;
  points: { year: number; amount: number; partial: boolean }[];
};

export type DebtTrendsOptions = DebtHistoryOptions & { selected_year: number };

export type DebtTrends = { rows: DebtTrendRow[] };

const TRENDS: readonly { key: DebtTrendKey; direction: DebtDirection; figure: 'rest' | 'new' }[] = [
  { key: 'you_owe', direction: 'borrowed', figure: 'rest' },
  { key: 'borrowed', direction: 'borrowed', figure: 'new' },
  { key: 'owed_to_you', direction: 'lent', figure: 'rest' },
  { key: 'lent', direction: 'lent', figure: 'new' },
];

const BEFORE_ANY_DATE = '0000-01-01';

const round2 = (amount: number) => Math.round(amount * 100) / 100 || 0;

export class DebtReportService {
  constructor(
    private readonly debts: Pick<DebtService, 'ledger'>,
    private readonly rates: StoredRates,
    private readonly currencies: CurrencyService,
  ) {}

  summary(options: ReportPeriodOptions): Result<DebtSummaryReport> {
    const issues = this.periodIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const period = { from: options.from, to: options.to };
    const amounts = amountsIn(this.rates.storedRates(true), options.currency);
    const sides = this.sides();
    const before = addDays(period.from, -1);
    const progress = (debts: DebtLedger[]): DebtProgress => {
      const { rest: left, new: added, repaid } = flowOf(debts, period, amounts);
      const fromBefore = restSum(debts, before, amounts);
      const base = round2(fromBefore + added);
      return {
        owed: round2(repaid + left),
        repaid,
        left,
        from_before: fromBefore,
        new: added,
        repaid_percent: base > 0 ? percentage(repaid, base) : null,
      };
    };
    const lines = (debts: DebtLedger[]): DebtCostLine[] =>
      debts.map((debt) => {
        const amount = amounts.amountAtStart(debt);
        const toRepay = amounts.toRepayAtStart(debt);
        return { id: debt.id, name: debt.name, ...costOf(amount, toRepay) };
      });
    const closed = (debts: DebtLedger[]) =>
      costRow(lines(debts.filter((debt) => debt.closed_on !== null && inRange(debt.closed_on, period))));
    const open = (debts: DebtLedger[]) => {
      const found = lines(
        debts.filter((debt) => isOpenOn(debt, period.to) && round2(debt.to_repay - debt.amount) !== 0),
      ).sort((a, b) => (b.percent ?? -Infinity) - (a.percent ?? -Infinity) || a.name.localeCompare(b.name));
      return { ...costRow(found), debts: found };
    };
    const spotlight = {
      closed: { borrowed: closed(sides.borrowed), lent: closed(sides.lent) },
      open: { borrowed: open(sides.borrowed), lent: open(sides.lent) },
    };
    const borrowed = progress(sides.borrowed);
    const lent = progress(sides.lent);
    return {
      ok: true,
      data: {
        period,
        you_owe: borrowed.left,
        owed_to_you: lent.left,
        progress: { borrowed, lent },
        spotlight,
        has_lent: sides.lent.some((debt) => isOpenSomeDayOf(debt, period)),
        unconverted: amounts.unconverted(),
      },
    };
  }

  monthlyTimeline(options: ReportPeriodOptions): Result<DebtTimelineReport> {
    const issues = this.periodIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const period = { from: options.from, to: options.to };
    const amounts = amountsIn(this.rates.storedRates(true), options.currency);
    const sides = this.sides();
    const year = period.from.slice(0, 4);
    const empty = { rest: 0, new: 0, repaid: 0 };
    const points = Array.from({ length: 12 }, (_, index): DebtTimelinePoint => {
      const month = index + 1;
      const start = `${year}-${String(month).padStart(2, '0')}-01`;
      const end = monthEnd(start);
      if (start > period.to) return { month, borrowed: empty, lent: empty, partial: false, future: true };
      const endsInside = end > period.to;
      const monthInsidePeriod = { from: start < period.from ? period.from : start, to: endsInside ? period.to : end };
      const flow = (debts: DebtLedger[]) => ({
        ...flowOf(debts, monthInsidePeriod, amounts),
        rest: restSum(debts, monthInsidePeriod.to, amounts),
      });
      return { month, borrowed: flow(sides.borrowed), lent: flow(sides.lent), partial: endsInside, future: false };
    });
    return { ok: true, data: { period, points, unconverted: amounts.unconverted() } };
  }

  openDebts(options: ReportPeriodOptions): Result<DebtListReport> {
    const issues = this.periodIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const period = { from: options.from, to: options.to };
    const amounts = amountsIn(this.rates.storedRates(true), options.currency);
    const rows = this.debts
      .ledger()
      .filter((debt) => isOpenOn(debt, period.to))
      .map((debt) => listRow(debt, period.to, amounts))
      .sort((a, b) => byDeadline(a.deadline, b.deadline) || a.name.localeCompare(b.name));
    return { ok: true, data: { period, rows, unconverted: amounts.unconverted() } };
  }

  closedDebts(options: ReportPeriodOptions): Result<DebtListReport> {
    const issues = this.periodIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const period = { from: options.from, to: options.to };
    const amounts = amountsIn(this.rates.storedRates(true), options.currency);
    const rows = this.debts
      .ledger()
      .filter((debt) => debt.closed_on !== null && inRange(debt.closed_on, period))
      .map((debt) => listRow(debt, period.to, amounts))
      .sort((a, b) => (b.closed_on ?? '').localeCompare(a.closed_on ?? '') || a.name.localeCompare(b.name));
    return { ok: true, data: { period, rows, unconverted: amounts.unconverted() } };
  }

  history(options: DebtHistoryOptions): Result<DebtHistoryPoint[]> {
    const issues = historyIssues(options, this.currencies.defaultCodes());
    if (issues.length > 0) return { ok: false, issues };
    const amounts = amountsIn(this.rates.storedRates(true), options.currency);
    const sides = this.sides();
    const current = options.current_period?.to;
    return {
      ok: true,
      data: yearsInRange(options).map((year) => {
        const yearEnd = `${year}-12-31`;
        const partial = current !== undefined && current.startsWith(`${year}-`) && current < yearEnd;
        const span = { from: `${year}-01-01`, to: partial ? current : yearEnd };
        const flow = (debts: DebtLedger[]): DebtYearFlow => ({
          ...flowOf(debts, span, amounts),
          difference: debts
            .filter((debt) => debt.closed_on !== null && inRange(debt.closed_on, span))
            .reduce((sum, debt) => round2(sum + amounts.toRepayAtStart(debt) - amounts.amountAtStart(debt)), 0),
        });
        return { year, partial, borrowed: flow(sides.borrowed), lent: flow(sides.lent) };
      }),
    };
  }

  trends(options: DebtTrendsOptions): Result<DebtTrends> {
    const history = this.history(options);
    if (!history.ok) return history;
    const hasLent = this.debts.ledger().some((debt) => debt.direction === 'lent');
    const rows = TRENDS.filter((trend) => hasLent || trend.direction !== 'lent').map(({ key, direction, figure }) => {
      const points = history.data.map((point) => ({
        year: point.year,
        amount: point[direction][figure],
        partial: point.partial,
      }));
      return { key, growth_percent: balanceGrowth(points, options.selected_year), points };
    });
    return { ok: true, data: { rows } };
  }

  private sides(): DebtSides<DebtLedger[]> {
    const sides: DebtSides<DebtLedger[]> = { borrowed: [], lent: [] };
    for (const debt of this.debts.ledger()) sides[debt.direction].push(debt);
    return sides;
  }

  private periodIssues(options: ReportPeriodOptions): Issue[] {
    return periodReportIssues(options, this.currencies.defaultCodes());
  }
}

function inRange(day: string, range: DateRange): boolean {
  return day >= range.from && day <= range.to;
}

function isOpenOn(debt: DebtLedger, day: string): boolean {
  return debt.start <= day && (debt.closed_on === null || debt.closed_on > day);
}

function isOpenSomeDayOf(debt: DebtLedger, period: DateRange): boolean {
  return debt.start <= period.to && (debt.closed_on === null || debt.closed_on >= period.from);
}

function costOf(amount: number, toRepay: number): Omit<DebtCostRow, 'count'> {
  const difference = round2(toRepay - amount);
  return { amount, to_repay: toRepay, difference, percent: amount > 0 ? percentage(difference, amount) : null };
}

function costRow(lines: DebtCostLine[]): DebtCostRow {
  const amount = lines.reduce((sum, line) => round2(sum + line.amount), 0);
  const toRepay = lines.reduce((sum, line) => round2(sum + line.to_repay), 0);
  return { count: lines.length, ...costOf(amount, toRepay) };
}

function amountsIn(rates: RateLookup, checkedCurrency: string) {
  const missing = new Map<number, Set<string>>();
  const miss = (debt: DebtLedger, from: string) => missing.set(debt.id, (missing.get(debt.id) ?? new Set()).add(from));
  const convert = (debt: DebtLedger, amount: number, day: string) => {
    if (amount === 0) return 0;
    const found = rates.rate(debt.currency, checkedCurrency, day);
    if (found) return round2(amount * found.rate);
    miss(debt, debt.currency);
    return 0;
  };
  const repaid = (debt: DebtLedger, repayment: DebtLedgerRepayment) => {
    if (repayment.amount !== null) return convert(debt, repayment.amount, repayment.date);
    miss(debt, repayment.original_currency);
    return 0;
  };
  return {
    restAtRateOfDay: (debt: DebtLedger, day: string) => convert(debt, restOn(debt, day), day),
    toRepayAtStart: (debt: DebtLedger) => convert(debt, debt.to_repay, debt.start),
    amountAtStart: (debt: DebtLedger) => convert(debt, debt.amount, debt.start),
    repaidAtTheirDates: (debt: DebtLedger, range: DateRange) =>
      debt.repayments
        .filter((item) => inRange(item.date, range))
        .reduce((sum, item) => round2(sum + repaid(debt, item)), 0),
    unconverted: (): UnconvertedSummary => ({
      count: missing.size,
      currencies: [...new Set([...missing.values()].flatMap((codes) => [...codes]))].sort((a, b) => a.localeCompare(b)),
    }),
  };
}

type DebtAmounts = ReturnType<typeof amountsIn>;

function restSum(debts: DebtLedger[], day: string, amounts: DebtAmounts): number {
  return debts.reduce((sum, debt) => round2(sum + amounts.restAtRateOfDay(debt, day)), 0);
}

function flowOf(debts: DebtLedger[], span: DateRange, amounts: DebtAmounts): DebtFlow {
  let added = 0;
  let repaid = 0;
  for (const debt of debts) {
    if (inRange(debt.start, span)) added = round2(added + amounts.toRepayAtStart(debt));
    repaid = round2(repaid + amounts.repaidAtTheirDates(debt, span));
  }
  return { rest: restSum(debts, span.to, amounts), new: added, repaid };
}

function listRow(debt: DebtLedger, end: string, amounts: DebtAmounts): DebtListRow {
  const closed = debt.closed_on !== null && debt.closed_on <= end;
  let own = 0;
  for (const repayment of debt.repayments) if (repayment.date <= end) own = round2(own + (repayment.amount ?? 0));
  const amount = amounts.amountAtStart(debt);
  const toRepay = amounts.toRepayAtStart(debt);
  const overdue = debt.deadline !== null && debt.deadline < end;
  return {
    id: debt.id,
    name: debt.name,
    direction: debt.direction,
    currency: debt.currency,
    amount,
    to_repay: toRepay,
    repaid: amounts.repaidAtTheirDates(debt, { from: BEFORE_ANY_DATE, to: end }),
    rest: amounts.restAtRateOfDay(debt, end),
    progress: debt.to_repay === 0 ? 0 : round2((own / debt.to_repay) * 100),
    deadline: debt.deadline,
    status: closed ? 'closed' : overdue ? 'overdue' : 'open',
    closed_on: closed ? debt.closed_on : null,
    difference: closed ? round2(toRepay - amount) : null,
  };
}

function byDeadline(a: string | null, b: string | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a.localeCompare(b);
}
