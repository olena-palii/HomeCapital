import type { AccountStatus, balances, InstitutionKind, ReadRepository, statementImports, statements } from '@db';
import type { AccountBalanceService, HeldBalance } from './account-balances';
import type { AccountListRow, AccountService } from './accounts';
import { addDays, errorSortColumn, localDate, overlap, previousMonthEnd } from './core';
import type { DateRange, Result, SortOrder } from './core';

/** Whether the statements of an account cover every day checked, some of them, or none. */
export type StatementCoverage = 'covered' | 'partly' | 'none';

/** One account and currency of the page Balance Check. */
export type BalanceCheckRow = {
  account_id: number;
  account_name: string;
  account_number: string | null;
  iban: string | null;
  /** The currency of the account; null for a multi-currency account. */
  account_currency: string | null;
  account_status: AccountStatus;
  institution_id: number;
  institution_name: string;
  institution_kind: InstitutionKind;
  currency: string;
  /** The balance on the last day. */
  balance: number;
  /** The date of the last transaction up to the last day; null without one. */
  last_transaction: string | null;
  /** The written balances of the latest date that has one, up to the last day, summed. */
  written: number | null;
  written_on: string | null;
  /** The balance on the date of `written_on`. */
  on_that_day: number | null;
  /** `on_that_day` less `written`, at two decimals. */
  difference: number | null;
  coverage: StatementCoverage | null;
};

/** A run of the days checked, and the statement imports that cover it. */
export type BalanceCheckStretch = DateRange & { covered: boolean; imports: { id: number; file_name: string }[] };

/** One written balance of a row against what the account held on its date. */
export type WrittenBalanceLine = {
  id: number;
  date: string;
  amount: number;
  description: string | null;
  on_that_day: number;
  /** On the first line of a date only: `on_that_day` less the written balances of that date. */
  difference: number | null;
};

/** What the details of a row show. */
export type BalanceCheckDetails = {
  coverage: StatementCoverage | null;
  /** The days checked, oldest first: covered and gaps in turn. */
  stretches: BalanceCheckStretch[];
  /** Newest first. */
  written: WrittenBalanceLine[];
};

/** The days checked of an account that no statement of it covers. */
export type AccountGaps = {
  account_id: number;
  /** Oldest first, never empty. */
  gaps: DateRange[];
  /** Whether Balance Check has a row of the account for the same period. */
  in_balance_check: boolean;
};

export const errorAccountMissing = 'Account not found';

/** The columns the rows sort by; a tie goes by the institution, the account, then the currency. */
const SORTABLE = [
  'institution_name',
  'account_name',
  'currency',
  'balance',
  'last_transaction',
  'written',
  'written_on',
  'on_that_day',
  'difference',
  'coverage',
] as const;

export type BalanceCheckSort = (typeof SORTABLE)[number];

/** The rows asked for: the period of the selected year, the filters, and the search. An empty list filters nothing. */
export type BalanceCheckFilter = {
  /** The period of the selected year; without one, all years. */
  period?: DateRange;
  institution_id?: number[];
  account_id?: number[];
  status?: AccountStatus[];
  coverage?: StatementCoverage[];
  /** Only the rows whose difference is not 0.00. */
  with_difference?: boolean;
  search?: string;
  sortBy?: BalanceCheckSort;
  sortOrder?: SortOrder;
};

export type BalanceCheckListOptions = BalanceCheckFilter & { page?: number; size?: number };

/** A written balance as the check reads it. */
export type WrittenBalanceRow = (typeof balances)['$inferSelect'];

/** The period of a statement of an account as the check reads it. */
export type StatementPeriodRow = (typeof statements)['$inferSelect'];

/** A statement import as the check names it. */
export type StatementFileRow = (typeof statementImports)['$inferSelect'];

/** A run of days checked that statements cover, or do not; `imports` are the statement imports that cover them. */
type Stretch = DateRange & { covered: boolean; imports: number[] };

/** The columns of an export file, as the table shows them: the account in the columns that name it. */
const EXPORT_COLUMNS: [header: string, cell: (row: BalanceCheckRow) => string][] = [
  ['Institution', (row) => row.institution_name],
  ['Account Name', (row) => row.account_name],
  ['Account Number', (row) => row.account_number ?? row.iban ?? ''],
  ['Currency', (row) => row.currency],
  ['Balance', (row) => amountCell(row.balance)],
  ['Last transaction', (row) => row.last_transaction ?? ''],
  ['Written', (row) => amountCell(row.written)],
  ['Written on', (row) => row.written_on ?? ''],
  ['On that day', (row) => amountCell(row.on_that_day)],
  ['Difference', (row) => amountCell(row.difference)],
  ['Coverage', (row) => (row.coverage ? COVERAGE_NAMES[row.coverage] : '')],
];

const COVERAGE_NAMES: Record<StatementCoverage, string> = { covered: 'Covered', partly: 'Partly', none: 'None' };

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

/** Order of names: ignoring case, numbers by value. */
const NAME_ORDER = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

const amountCell = (amount: number | null) => (amount === null ? '' : amount.toFixed(2));

const round2 = (amount: number) => Math.round(amount * 100) / 100 || 0;

/** What an account and a currency are known by. */
const keyOf = (accountId: number, currency: string) => `${accountId} ${currency}`;

/**
 * The check of the balances of the accounts: what each holds by its transactions against the balances the user wrote
 * down, and which days its statements cover. Reads only; what an account held is asked of `AccountBalanceService`.
 */
export class BalanceCheckService {
  constructor(
    private readonly accountBalances: AccountBalanceService,
    private readonly written: ReadRepository<WrittenBalanceRow>,
    private readonly accounts: AccountService,
    private readonly statements: ReadRepository<StatementPeriodRow>,
    private readonly imports: ReadRepository<StatementFileRow>,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /**
   * The rows of the page.
   * @param options - the period, the filters, the search, the sort, and the 1-based page of `size` rows, 20 by default.
   * @returns the rows of the page and the number of all matching rows.
   * @throws Error when `sortBy` is not a sortable column.
   */
  list(options: BalanceCheckListOptions = {}): { items: BalanceCheckRow[]; total: number } {
    const page = Math.max(1, options.page ?? 1);
    const size = Math.max(1, options.size ?? 20);
    const rows = this.matching(options);
    return { items: rows.slice((page - 1) * size, page * size), total: rows.length };
  }

  /**
   * Every row `list` matches, as a table under the headers of the page.
   * @param options - as `list` takes them; the page is not read.
   */
  export(options: BalanceCheckListOptions = {}): string[][] {
    return [
      EXPORT_COLUMNS.map(([header]) => header),
      ...this.matching(options).map((row) => EXPORT_COLUMNS.map(([, cell]) => cell(row))),
    ];
  }

  /**
   * The coverage and the written balances of one row.
   * @param accountId - the account.
   * @param currency - the currency of the row.
   * @param period - the period of the selected year; none for all years.
   */
  details(accountId: number, currency: string, period?: DateRange): Result<BalanceCheckDetails> {
    const account = this.accounts.list({ size: ALL }).items.find((item) => item.id === accountId);
    if (!account) return { ok: false, issues: [{ message: errorAccountMissing }] };
    const lastDay = this.lastDay(period);
    const records = this.written
      .export({
        selection: {
          filter: { account_id: accountId, original_currency: currency },
          ranges: [{ column: 'date', lte: lastDay }],
        },
        sort: [],
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    const held = this.heldOn([...records.map((record) => record.date), lastDay]);
    const stretches = stretchesChecked(
      account,
      this.ownStatements(this.statements.find({ account_id: accountId }), () => account),
      firstTransactionOf(held.get(lastDay)!.values(), accountId),
      period,
      lastDay,
    );
    const names = this.importNames(stretches?.flatMap((stretch) => stretch.imports) ?? []);
    return {
      ok: true,
      data: {
        coverage: stretches && coverageOf(stretches),
        stretches: (stretches ?? []).map((stretch) => ({
          ...stretch,
          imports: stretch.imports.map((id) => ({ id, file_name: names.get(id)! })),
        })),
        written: records.map((record, index) => {
          const onThatDay = held.get(record.date)!.get(keyOf(accountId, currency))?.original_amount ?? 0;
          const firstOfDate = records[index - 1]?.date !== record.date;
          const sum = records.filter((other) => other.date === record.date);
          return {
            id: record.id,
            date: record.date,
            amount: record.original_amount,
            description: record.description,
            on_that_day: onThatDay,
            difference: firstOfDate
              ? round2(onThatDay - sum.reduce((total, other) => total + other.original_amount, 0))
              : null,
          };
        }),
      },
    };
  }

  /**
   * The accounts with a day checked that no statement covers, for the warning of the page Accounts. The days are
   * those of the coverage, but the month that is not over is not checked, and an account of Cash is checked only
   * when it has a statement of its own.
   * @param period - the period of the selected year; none for all years.
   * @returns the accounts with a gap only.
   */
  gaps(period?: DateRange): AccountGaps[] {
    const pageLastDay = this.lastDay(period);
    const finished = previousMonthEnd(localDate(this.now()));
    const accounts = new Map(this.accounts.list({ size: ALL }).items.map((account) => [account.id, account]));
    const held = [...this.heldOn([pageLastDay]).get(pageLastDay)!.values()];
    const periods = this.periodsByAccount(accounts);
    const lastDay = pageLastDay < finished ? pageLastDay : finished;
    const stretches = this.stretchesByAccount(accounts, periods, held, period, lastDay);
    const inBalanceCheck = new Set([
      ...held.map((item) => item.account_id),
      ...[...this.latestWritten(pageLastDay).values()].map((written) => written.accountId),
    ]);
    return [...accounts.values()].flatMap(({ id, institution_kind }) => {
      if (institution_kind === 'cash' && !periods.has(id)) return [];
      const gaps = (stretches(id) ?? []).filter((stretch) => !stretch.covered).map(({ from, to }) => ({ from, to }));
      return gaps.length > 0 ? [{ account_id: id, gaps, in_balance_check: inBalanceCheck.has(id) }] : [];
    });
  }

  /** The file names of statement imports, by id. */
  private importNames(ids: number[]): Map<number, string> {
    if (ids.length === 0) return new Map();
    const rows = this.imports.export({ selection: { oneOf: [{ column: 'id', values: ids }] }, sort: [] });
    return new Map(rows.map((row) => [row.id, row.file_name]));
  }

  /** What every account held on each of the days, by account and currency, in one read. */
  private heldOn(days: string[]): Map<string, Map<string, HeldBalance>> {
    const sorted = [...new Set(days)].sort((a, b) => a.localeCompare(b));
    return new Map(
      this.accountBalances
        .heldOnDays(sorted)
        .map((balances, index) => [sorted[index], new Map(balances.map((item) => [heldKey(item), item]))]),
    );
  }

  /** The rows the filters and the search match, in the order asked. */
  private matching(options: BalanceCheckFilter): BalanceCheckRow[] {
    const { sortBy, sortOrder = 'asc' } = options;
    if (sortBy && !SORTABLE.includes(sortBy)) throw new Error(errorSortColumn(sortBy, SORTABLE));
    const rows = this.rows(options.period).filter(matches(options));
    return rows.sort((a, b) => (sortBy ? byColumn(a, b, sortBy, sortOrder) : 0) || byAccount(a, b));
  }

  /** The last day of the count: the end of the period, or today when it ends later or there is no period. */
  private lastDay(period: DateRange | undefined): string {
    const today = localDate(this.now());
    return period && period.to < today ? period.to : today;
  }

  /** Every row of a period: an account and a currency with a start balance, a transaction, or a written balance. */
  private rows(period: DateRange | undefined): BalanceCheckRow[] {
    const lastDay = this.lastDay(period);
    const accounts = new Map(this.accounts.list({ size: ALL }).items.map((account) => [account.id, account]));
    const latest = this.latestWritten(lastDay);
    const held = this.heldOn([...[...latest.values()].map((written) => written.date), lastDay]);
    const keys = new Map<string, { accountId: number; currency: string }>();
    for (const item of held.get(lastDay)!.values())
      keys.set(heldKey(item), { accountId: item.account_id, currency: item.original_currency });
    for (const [key, { accountId, currency }] of latest) keys.set(key, { accountId, currency });
    const stretches = this.stretchesByAccount(
      accounts,
      this.periodsByAccount(accounts),
      held.get(lastDay)!.values(),
      period,
      lastDay,
    );
    return [...keys].map(([key, { accountId, currency }]) => {
      const now = held.get(lastDay)!.get(key);
      const written = latest.get(key);
      const checked = stretches(accountId);
      const onThatDay = written ? (held.get(written.date)!.get(key)?.original_amount ?? 0) : null;
      return {
        ...accountColumns(accounts.get(accountId)!),
        currency,
        balance: now?.original_amount ?? 0,
        last_transaction: now?.last_transaction ?? null,
        written: written ? round2(written.sum) : null,
        written_on: written?.date ?? null,
        on_that_day: onThatDay,
        difference: written ? round2(onThatDay! - written.sum) : null,
        coverage: checked && coverageOf(checked),
      };
    });
  }

  /** The statements of every account that count, by account; an account without one is not in the map. */
  private periodsByAccount(accounts: Map<number, AccountListRow>): Map<number, StatementPeriodRow[]> {
    const periods = new Map<number, StatementPeriodRow[]>();
    for (const statement of this.ownStatements(this.statements.find({}), (accountId) => accounts.get(accountId)))
      periods.set(statement.account_id, [...(periods.get(statement.account_id) ?? []), statement]);
    return periods;
  }

  /**
   * The days checked of each account as runs of covered days and gaps.
   * @param accounts - the accounts by id.
   * @param periods - their statements that count.
   * @param held - what they held on the last day, for the date of the first transaction.
   * @param period - the period asked; none for all years.
   * @param lastDay - the last day of the count.
   * @returns the runs of an account; null when it has no day to check.
   */
  private stretchesByAccount(
    accounts: Map<number, AccountListRow>,
    periods: Map<number, StatementPeriodRow[]>,
    held: Iterable<HeldBalance>,
    period: DateRange | undefined,
    lastDay: string,
  ): (accountId: number) => Stretch[] | null {
    const balances = [...held];
    return (accountId) =>
      stretchesChecked(
        accounts.get(accountId)!,
        periods.get(accountId) ?? [],
        firstTransactionOf(balances, accountId),
        period,
        lastDay,
      );
  }

  /**
   * The statements of accounts that count: those whose import is of the institution of the account. A statement of
   * another institution only wrote the other sides of its rows, and says nothing of the other days of the account.
   * @param statements - the statements.
   * @param accountOf - the account of a statement, by its id.
   */
  private ownStatements(
    statements: StatementPeriodRow[],
    accountOf: (accountId: number) => AccountListRow | undefined,
  ): StatementPeriodRow[] {
    const institutions = new Map(this.imports.find({}).map((item) => [item.id, item.institution_id]));
    return statements.filter(
      (statement) => institutions.get(statement.import_id) === accountOf(statement.account_id)?.institution_id,
    );
  }

  /** Per account and currency, the sum of the written balances of its latest date up to the last day. */
  private latestWritten(lastDay: string) {
    const records = this.written.export({ selection: { ranges: [{ column: 'date', lte: lastDay }] }, sort: [] });
    const latest = new Map<string, { accountId: number; currency: string; date: string; sum: number }>();
    for (const { account_id, original_currency, original_amount, date } of records) {
      const key = keyOf(account_id, original_currency);
      const found = latest.get(key);
      if (found && found.date > date) continue;
      const before = found?.date === date ? found.sum : 0;
      latest.set(key, { accountId: account_id, currency: original_currency, date, sum: before + original_amount });
    }
    return latest;
  }
}

/**
 * The days of an account to check: from the first day of the period, or from the start of the account when it starts
 * later, to the last day; a closed account up to the last day of its last statement. The start is the earliest of the
 * dates of its start balances and the first day of its first statement. Without a period they run from the start,
 * and from the first transaction of an account without one.
 * @returns null when there is no day to check.
 */
function daysChecked(
  account: AccountListRow,
  statements: StatementPeriodRow[],
  firstTransaction: string | undefined,
  period: DateRange | undefined,
  lastDay: string,
): DateRange | null {
  const [start] = [
    ...account.start_balances.map((balance) => balance.date),
    ...statements.map((statement) => statement.period_from),
  ].sort();
  let from: string | undefined = start ?? firstTransaction;
  if (period) from = start && start > period.from ? start : period.from;
  let to = lastDay;
  if (account.status === 'closed') {
    const [last] = statements.map((statement) => statement.period_to).sort((a, b) => b.localeCompare(a));
    if (!last) return null;
    if (last < to) to = last;
  }
  return from && from <= to ? { from, to } : null;
}

/** The date of the first transaction of an account, whatever its currency; undefined without one. */
function firstTransactionOf(held: Iterable<HeldBalance>, accountId: number): string | undefined {
  const [first] = [...held]
    .flatMap((item) => (item.account_id === accountId && item.first_transaction ? [item.first_transaction] : []))
    .sort((a, b) => a.localeCompare(b));
  return first;
}

/**
 * The days checked of an account as runs of covered days and gaps; null when it has no day to check.
 */
function stretchesChecked(
  account: AccountListRow,
  statements: StatementPeriodRow[],
  firstTransaction: string | undefined,
  period: DateRange | undefined,
  lastDay: string,
): Stretch[] | null {
  const days = daysChecked(account, statements, firstTransaction, period, lastDay);
  return days && stretchesOf(days, statements);
}

/** The days checked as runs, oldest first: covered by statements and not, in turn. */
function stretchesOf(days: DateRange, statements: StatementPeriodRow[]): Stretch[] {
  const inside = statements
    .flatMap((statement) => {
      const part = overlap({ from: statement.period_from, to: statement.period_to }, days);
      return part ? [{ ...part, import_id: statement.import_id }] : [];
    })
    .sort((a, b) => a.from.localeCompare(b.from) || a.import_id - b.import_id);
  const stretches: Stretch[] = [];
  /** The first day no stretch holds yet. */
  let next = days.from;
  for (const { from, to, import_id } of inside) {
    const last: Stretch | undefined = stretches[stretches.length - 1];
    if (last && from <= next) {
      if (!last.imports.includes(import_id)) last.imports.push(import_id);
      if (to >= next) {
        last.to = to;
        next = addDays(to, 1);
      }
      continue;
    }
    if (from > next) stretches.push({ from: next, to: addDays(from, -1), covered: false, imports: [] });
    stretches.push({ from, to, covered: true, imports: [import_id] });
    next = addDays(to, 1);
  }
  if (next <= days.to) stretches.push({ from: next, to: days.to, covered: false, imports: [] });
  return stretches;
}

/** What the stretches of the days checked add up to. */
function coverageOf(stretches: Stretch[]): StatementCoverage {
  if (stretches.every((stretch) => stretch.covered)) return 'covered';
  return stretches.some((stretch) => stretch.covered) ? 'partly' : 'none';
}

const heldKey = (item: HeldBalance) => keyOf(item.account_id, item.original_currency);

/** The columns of a row that tell its account. */
function accountColumns(account: AccountListRow) {
  return {
    account_id: account.id,
    account_name: account.name,
    account_number: account.account_number,
    iban: account.iban,
    account_currency: account.currency,
    account_status: account.status,
    institution_id: account.institution_id,
    institution_name: account.institution_name,
    institution_kind: account.institution_kind,
  };
}

/** Whether a row is one the filters and the search ask for. */
function matches(options: BalanceCheckFilter): (row: BalanceCheckRow) => boolean {
  const oneOf = <T>(values: T[] | undefined, value: T | null) =>
    !values?.length || (value !== null && values.includes(value));
  const term = options.search?.trim().toLowerCase() ?? '';
  return (row) =>
    oneOf(options.institution_id, row.institution_id) &&
    oneOf(options.account_id, row.account_id) &&
    oneOf(options.status, row.account_status) &&
    oneOf(options.coverage, row.coverage) &&
    (!options.with_difference || (row.difference !== null && row.difference !== 0)) &&
    (!term ||
      [row.account_name, row.account_number, row.iban, row.institution_name].some((text) =>
        text?.toLowerCase().includes(term),
      ));
}

/** The order of the page: the institution, the account, then the currency. */
function byAccount(a: BalanceCheckRow, b: BalanceCheckRow): number {
  return (
    NAME_ORDER.compare(a.institution_name, b.institution_name) ||
    a.institution_id - b.institution_id ||
    NAME_ORDER.compare(a.account_name, b.account_name) ||
    a.account_id - b.account_id ||
    a.currency.localeCompare(b.currency)
  );
}

/** Orders two rows by one column: numbers by value, text ignoring case, and empty cells last either way. */
function byColumn(a: BalanceCheckRow, b: BalanceCheckRow, column: BalanceCheckSort, order: SortOrder): number {
  const direction = order === 'asc' ? 1 : -1;
  if (column === 'institution_name' || column === 'account_name')
    return direction * NAME_ORDER.compare(a[column], b[column]);
  const [x, y] = [a[column], b[column]];
  if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
  return direction * (typeof x === 'number' ? x - (y as number) : x.localeCompare(y as string));
}
