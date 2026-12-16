import { addDays, historyIssues, monthEnd, percentage, periodReportIssues, seriesGrowth, yearsInRange } from './core';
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

/** A figure of each direction. */
export type DebtSides<T> = { borrowed: T; lent: T };

/** What a direction had to repay in a period and how much of it came back. */
export type DebtProgress = {
  /** `repaid + left`. */
  owed: number;
  /** The repayments of the period, each at the rate of its date; one above the rest counts whole. */
  repaid: number;
  /** The rest at the end of the period, at the rate of that day; never below 0. */
  left: number;
  /** The rest at the start of the period, at the rate of the day before it. */
  from_before: number;
  /** To repay of the debts that start in the period, at the rate of their Start. */
  new: number;
  /** Repaid of `from_before + new`, above 100 on an overpayment; `null` when that is not above 0. */
  repaid_percent: number | null;
};

/** Debts together: how many, their Amount and To repay, and To repay less Amount with its percent of Amount. */
export type DebtCostRow = {
  count: number;
  amount: number;
  to_repay: number;
  difference: number;
  /** Of Amount; `null` when Amount is not above 0. */
  percent: number | null;
};

/** A debt of the spotlight, Amount and To repay at the rate of its Start. */
export type DebtCostLine = {
  id: number;
  name: string;
  amount: number;
  to_repay: number;
  difference: number;
  percent: number | null;
};

/** What debts cost or earned: those closed in the period, and those open at its end with an expected difference. */
export type DebtSpotlight = {
  closed: DebtSides<DebtCostRow>;
  /** Only the open debts whose To repay differs from Amount, the largest percent first. */
  open: DebtSides<DebtCostRow & { debts: DebtCostLine[] }>;
};

export type DebtSummaryReport = {
  period: DateRange;
  /** What the Borrowed debts still owe at the end of the period: the debts of the capital of that day. */
  you_owe: number;
  /** What the Lent debts are still owed at the end of the period; never part of the capital. */
  owed_to_you: number;
  progress: DebtSides<DebtProgress>;
  spotlight: DebtSpotlight;
  /** Whether a Lent debt is open some day of the period: the Lent parts are shown only then. */
  has_lent: boolean;
  /** The debts with an amount without a rate, counted as 0, each named once. */
  unconverted: UnconvertedSummary;
};

/** What a direction owed at the end of a span, what it took on, and what came back in it. */
export type DebtFlow = {
  /** The rest at the end of the span, at the rate of that day. */
  rest: number;
  /** To repay of the debts that start in the span, at the rate of their Start. */
  new: number;
  /** The repayments of the span, each at the rate of its date. */
  repaid: number;
};

/** One month of the timeline. */
export type DebtTimelinePoint = {
  /** 1..12 */
  month: number;
  borrowed: DebtFlow;
  lent: DebtFlow;
  /** Whether the period ends inside the month before its last day: the rest is of the last day of the period. */
  partial: boolean;
  /** Whether the month starts after the period: all its values are 0. */
  future: boolean;
};

export type DebtTimelineReport = {
  period: DateRange;
  /** Always 12 months, January first, of the year the period starts in. */
  points: DebtTimelinePoint[];
  unconverted: UnconvertedSummary;
};

/** A debt of Open Debts or Closed Debts; the amounts in the report currency. */
export type DebtListRow = {
  id: number;
  name: string;
  direction: DebtDirection;
  /** The currency of the debt. */
  currency: string;
  /** At the rate of the Start. */
  amount: number;
  /** At the rate of the Start. */
  to_repay: number;
  /** The repayments by the end of the period, each at the rate of its date. */
  repaid: number;
  /** At the end of the period, at the rate of that day. */
  rest: number;
  /** Repaid of To repay in the currency of the debt, as a percent: above 100 when more came back. */
  progress: number;
  deadline: string | null;
  /** Of the end of the period: Overdue when the Deadline is before it. */
  status: DebtStatus;
  closed_on: string | null;
  /** Of a closed debt: To repay less Amount; null while open. */
  difference: number | null;
};

export type DebtListReport = { period: DateRange; rows: DebtListRow[]; unconverted: UnconvertedSummary };

/** The options of a report over years. */
export type DebtHistoryOptions = YearRange & {
  currency: string;
  /** The period of the current year: that year is of its last day. */
  current_period?: DateRange;
};

/** The flow of a year with the Difference of the debts closed in it. */
export type DebtYearFlow = DebtFlow & {
  /** To repay less Amount of the debts closed in the year, at the rate of their Start. */
  difference: number;
};

/** One year of the history. */
export type DebtHistoryPoint = {
  year: number;
  /** Whether `current_period` is in this year and ends before December 31. */
  partial: boolean;
  borrowed: DebtYearFlow;
  lent: DebtYearFlow;
};

export type DebtTrendKey = 'you_owe' | 'borrowed' | 'owed_to_you' | 'lent';

export type DebtTrendRow = {
  key: DebtTrendKey;
  /** From the first whole year above 0 to the latest whole year; `null` without two such years. */
  growth_percent: number | null;
  /** One point per year of the range, oldest first. */
  points: { year: number; amount: number; partial: boolean }[];
};

/** You Owe and Borrowed, then Owed to You and Lent only with Lent debts. */
export type DebtTrends = { rows: DebtTrendRow[] };

/** Each line of the trends: the direction and the figure of a year it reads. */
const TRENDS: readonly { key: DebtTrendKey; direction: DebtDirection; figure: 'rest' | 'new' }[] = [
  { key: 'you_owe', direction: 'borrowed', figure: 'rest' },
  { key: 'borrowed', direction: 'borrowed', figure: 'new' },
  { key: 'owed_to_you', direction: 'lent', figure: 'rest' },
  { key: 'lent', direction: 'lent', figure: 'new' },
];

const round2 = (amount: number) => Math.round(amount * 100) / 100 || 0;

/**
 * The debts lent and borrowed in one default currency, worked out from the ledger of `DebtService`. Reads only.
 */
export class DebtReportService {
  constructor(
    private readonly debts: Pick<DebtService, 'ledger'>,
    private readonly rates: StoredRates,
    private readonly currencies: CurrencyService,
  ) {}

  /**
   * What is owed at the end of a period.
   * @param options - default currency and the inclusive date range.
   */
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
        const amount = amounts.amount(debt);
        const toRepay = amounts.toRepay(debt);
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
        has_lent: sides.lent.some(
          (debt) => debt.start <= period.to && (debt.closed_on === null || debt.closed_on >= period.from),
        ),
        unconverted: amounts.unconverted(),
      },
    };
  }

  /**
   * What is owed month by month, over the 12 months of the year a period starts in.
   * @param options - default currency and the inclusive date range.
   */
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
      // The flows of a month count only inside the period, so the months add up to the period.
      const span = { from: start < period.from ? period.from : start, to: end > period.to ? period.to : end };
      const day = end > period.to ? period.to : end;
      const flow = (debts: DebtLedger[]) => ({ ...flowOf(debts, span, amounts), rest: restSum(debts, day, amounts) });
      return { month, borrowed: flow(sides.borrowed), lent: flow(sides.lent), partial: end > period.to, future: false };
    });
    return { ok: true, data: { period, points, unconverted: amounts.unconverted() } };
  }

  /**
   * The debts open at the end of a period, nearest Deadline first and none last.
   * @param options - default currency and the inclusive date range.
   */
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

  /**
   * The debts closed in a period, by hand or by their repayments, newest first.
   * @param options - default currency and the inclusive date range.
   */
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

  /**
   * What is owed and what moved in every year of a range.
   * @param options - default currency, the inclusive range of years, and optionally the period of the current year.
   * @returns one point per year, oldest first: of December 31, the year of `current_period` of its last day.
   */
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
            .reduce((sum, debt) => round2(sum + amounts.toRepay(debt) - amounts.amount(debt)), 0),
        });
        return { year, partial, borrowed: flow(sides.borrowed), lent: flow(sides.lent) };
      }),
    };
  }

  /**
   * The years of `history` per line, with the growth across whole years.
   * @param options - default currency, the inclusive range of years, and optionally the period of the current year.
   */
  trends(options: DebtHistoryOptions): Result<DebtTrends> {
    const history = this.history(options);
    if (!history.ok) return history;
    const hasLent = this.debts.ledger().some((debt) => debt.direction === 'lent');
    const rows = TRENDS.filter((trend) => hasLent || trend.direction !== 'lent').map(({ key, direction, figure }) => {
      const points = history.data.map((point) => ({
        year: point.year,
        amount: point[direction][figure],
        partial: point.partial,
      }));
      return { key, growth_percent: seriesGrowth(points.filter((point) => !point.partial)), points };
    });
    return { ok: true, data: { rows } };
  }

  /** The debts of the ledger by direction. */
  private sides(): DebtSides<DebtLedger[]> {
    const sides: DebtSides<DebtLedger[]> = { borrowed: [], lent: [] };
    for (const debt of this.debts.ledger()) sides[debt.direction].push(debt);
    return sides;
  }

  /** Checks the options of a report of one period. */
  private periodIssues(options: ReportPeriodOptions): Issue[] {
    return periodReportIssues(options, this.currencies.defaultCodes());
  }
}

/** Whether a day is in an inclusive range. */
function inRange(day: string, range: DateRange): boolean {
  return day >= range.from && day <= range.to;
}

/** Whether a debt is open at the end of a day: started by then and not closed by then. */
function isOpenOn(debt: DebtLedger, day: string): boolean {
  return debt.start <= day && (debt.closed_on === null || debt.closed_on > day);
}

/** To repay less Amount, with its percent of Amount. */
function costOf(amount: number, toRepay: number): Omit<DebtCostRow, 'count'> {
  const difference = round2(toRepay - amount);
  return { amount, to_repay: toRepay, difference, percent: amount > 0 ? percentage(difference, amount) : null };
}

/** Debts of the spotlight together. */
function costRow(lines: DebtCostLine[]): DebtCostRow {
  const amount = lines.reduce((sum, line) => round2(sum + line.amount), 0);
  const toRepay = lines.reduce((sum, line) => round2(sum + line.to_repay), 0);
  return { count: lines.length, ...costOf(amount, toRepay) };
}

/**
 * The amounts of debts in a report currency, each at the stored rate of its day.
 * @param rates - the stored rates of this read.
 * @param currency - a default currency the caller has checked.
 */
function amountsIn(rates: RateLookup, currency: string) {
  const missing = new Map<number, Set<string>>();
  const miss = (debt: DebtLedger, from: string) => missing.set(debt.id, (missing.get(debt.id) ?? new Set()).add(from));
  const convert = (debt: DebtLedger, amount: number, day: string) => {
    if (amount === 0) return 0;
    const found = rates.rate(debt.currency, currency, day);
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
    /** The rest of a debt on a day, at the rate of that day. */
    rest: (debt: DebtLedger, day: string) => convert(debt, restOn(debt, day), day),
    /** To repay of a debt at the rate of its Start. */
    toRepay: (debt: DebtLedger) => convert(debt, debt.to_repay, debt.start),
    /** Amount of a debt at the rate of its Start. */
    amount: (debt: DebtLedger) => convert(debt, debt.amount, debt.start),
    /** The repayments of a debt in a range, each at the rate of its date. */
    repaid: (debt: DebtLedger, range: DateRange) =>
      debt.repayments
        .filter((item) => inRange(item.date, range))
        .reduce((sum, item) => round2(sum + repaid(debt, item)), 0),
    /** The debts that had an amount without a rate so far, each once. */
    unconverted: (): UnconvertedSummary => ({
      count: missing.size,
      currencies: [...new Set([...missing.values()].flatMap((codes) => [...codes]))].sort((a, b) => a.localeCompare(b)),
    }),
  };
}

/** The amounts of debts in one report currency. */
type Amounts = ReturnType<typeof amountsIn>;

/** The rests of debts on a day together. */
function restSum(debts: DebtLedger[], day: string, amounts: Amounts): number {
  return debts.reduce((sum, debt) => round2(sum + amounts.rest(debt, day)), 0);
}

/** What debts owe at the end of a span, took on in it, and got back in it. */
function flowOf(debts: DebtLedger[], span: DateRange, amounts: Amounts): DebtFlow {
  let added = 0;
  let repaid = 0;
  for (const debt of debts) {
    if (inRange(debt.start, span)) added = round2(added + amounts.toRepay(debt));
    repaid = round2(repaid + amounts.repaid(debt, span));
  }
  return { rest: restSum(debts, span.to, amounts), new: added, repaid };
}

/** A debt as a list of the report gives it, at the end of a period. */
function listRow(debt: DebtLedger, end: string, amounts: Amounts): DebtListRow {
  const closed = debt.closed_on !== null && debt.closed_on <= end;
  let own = 0;
  for (const repayment of debt.repayments) if (repayment.date <= end) own = round2(own + (repayment.amount ?? 0));
  const amount = amounts.amount(debt);
  const toRepay = amounts.toRepay(debt);
  const overdue = debt.deadline !== null && debt.deadline < end;
  return {
    id: debt.id,
    name: debt.name,
    direction: debt.direction,
    currency: debt.currency,
    amount,
    to_repay: toRepay,
    repaid: amounts.repaid(debt, { from: '0000-01-01', to: end }),
    rest: amounts.rest(debt, end),
    progress: debt.to_repay === 0 ? 0 : round2((own / debt.to_repay) * 100),
    deadline: debt.deadline,
    status: closed ? 'closed' : overdue ? 'overdue' : 'open',
    closed_on: closed ? debt.closed_on : null,
    difference: closed ? round2(toRepay - amount) : null,
  };
}

/** Deadlines nearest first, none last. */
function byDeadline(a: string | null, b: string | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a.localeCompare(b);
}
