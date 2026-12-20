import type { AccountStatus, balances, InstitutionKind, ReadRepository, statementImports, statements } from '@db';
import type { AccountBalanceService, HeldBalance } from './account-balances';
import type { AccountListRow, AccountService } from './accounts';
import { addDays, errorSortColumn, localDate, overlap, previousMonthEnd } from './core';
import type { DateRange, Result, SortOrder } from './core';

export type StatementCoverage = 'covered' | 'partly' | 'none';

export type BalanceCheckRow = {
  account_id: number;
  account_name: string;
  account_number: string | null;
  iban: string | null;
  account_currency: string | null;
  account_status: AccountStatus;
  institution_id: number;
  institution_name: string;
  institution_kind: InstitutionKind;
  currency: string;
  balance: number;
  last_transaction: string | null;
  written: number | null;
  written_on: string | null;
  on_that_day: number | null;
  difference: number | null;
  coverage: StatementCoverage | null;
};

export type BalanceCheckStretch = DateRange & { covered: boolean; imports: { id: number; file_name: string }[] };

export type WrittenBalanceLine = {
  id: number;
  date: string;
  amount: number;
  description: string | null;
  on_that_day: number;
  difference: number | null;
};

export type BalanceCheckDetails = {
  coverage: StatementCoverage | null;
  stretches: BalanceCheckStretch[];
  written: WrittenBalanceLine[];
};

export type AccountGaps = {
  account_id: number;
  gaps: DateRange[];
  in_balance_check: boolean;
};

export const errorAccountMissing = 'Account not found';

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

export type BalanceCheckFilter = {
  period?: DateRange;
  institution_id?: number[];
  account_id?: number[];
  status?: AccountStatus[];
  coverage?: StatementCoverage[];
  with_difference?: boolean;
  search?: string;
  sortBy?: BalanceCheckSort;
  sortOrder?: SortOrder;
};

export type BalanceCheckListOptions = BalanceCheckFilter & { page?: number; size?: number };

export type WrittenBalanceRow = (typeof balances)['$inferSelect'];

export type StatementPeriodRow = (typeof statements)['$inferSelect'];

export type StatementFileRow = (typeof statementImports)['$inferSelect'];

type Stretch = DateRange & { covered: boolean; imports: number[] };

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

const COVERAGE_DEGREES: Record<StatementCoverage, number> = { none: 0, partly: 1, covered: 2 };

const ALL_ROWS = Number.MAX_SAFE_INTEGER;

const DEFAULT_PAGE_SIZE = 20;

const NAME_ORDER = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

const amountCell = (amount: number | null) => (amount === null ? '' : amount.toFixed(2));

const round2 = (amount: number) => Math.round(amount * 100) / 100 || 0;

const accountCurrencyKey = (accountId: number, currency: string) => `${accountId} ${currency}`;

export class BalanceCheckService {
  constructor(
    private readonly accountBalances: AccountBalanceService,
    private readonly written: ReadRepository<WrittenBalanceRow>,
    private readonly accounts: AccountService,
    private readonly statements: ReadRepository<StatementPeriodRow>,
    private readonly imports: ReadRepository<StatementFileRow>,
    private readonly now: () => Date = () => new Date(),
  ) {}

  list(options: BalanceCheckListOptions = {}): { items: BalanceCheckRow[]; total: number } {
    const page = Math.max(1, options.page ?? 1);
    const size = Math.max(1, options.size ?? DEFAULT_PAGE_SIZE);
    const rows = this.matching(options);
    return { items: rows.slice((page - 1) * size, page * size), total: rows.length };
  }

  export(options: BalanceCheckListOptions = {}): string[][] {
    return [
      EXPORT_COLUMNS.map(([header]) => header),
      ...this.matching(options).map((row) => EXPORT_COLUMNS.map(([, cell]) => cell(row))),
    ];
  }

  details(accountId: number, currency: string, period?: DateRange): Result<BalanceCheckDetails> {
    const account = this.accounts.list({ size: ALL_ROWS }).items.find((item) => item.id === accountId);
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
          const onThatDay = held.get(record.date)!.get(accountCurrencyKey(accountId, currency))?.original_amount ?? 0;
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

  gaps(period?: DateRange): AccountGaps[] {
    const pageLastDay = this.lastDay(period);
    const finished = previousMonthEnd(localDate(this.now()));
    const accounts = new Map(this.accounts.list({ size: ALL_ROWS }).items.map((account) => [account.id, account]));
    const held = [...this.heldOn([pageLastDay]).get(pageLastDay)!.values()];
    const statementsByAccount = this.ownStatementsByAccount(accounts);
    const lastDay = pageLastDay < finished ? pageLastDay : finished;
    const stretches = this.stretchesLookup(accounts, statementsByAccount, held, period, lastDay);
    const inBalanceCheck = new Set([
      ...held.map((item) => item.account_id),
      ...[...this.latestWritten(pageLastDay).values()].map((written) => written.accountId),
    ]);
    return [...accounts.values()].flatMap(({ id, institution_kind }) => {
      if (institution_kind === 'cash' && !statementsByAccount.has(id)) return [];
      const gaps = (stretches(id) ?? []).filter((stretch) => !stretch.covered).map(({ from, to }) => ({ from, to }));
      return gaps.length > 0 ? [{ account_id: id, gaps, in_balance_check: inBalanceCheck.has(id) }] : [];
    });
  }

  private importNames(ids: number[]): Map<number, string> {
    if (ids.length === 0) return new Map();
    const rows = this.imports.export({ selection: { oneOf: [{ column: 'id', values: ids }] }, sort: [] });
    return new Map(rows.map((row) => [row.id, row.file_name]));
  }

  private heldOn(days: string[]): Map<string, Map<string, HeldBalance>> {
    const sorted = [...new Set(days)].sort((a, b) => a.localeCompare(b));
    return new Map(
      this.accountBalances
        .heldOnDays(sorted)
        .map((balances, index) => [sorted[index], new Map(balances.map((item) => [heldKey(item), item]))]),
    );
  }

  private matching(options: BalanceCheckFilter): BalanceCheckRow[] {
    const { sortBy, sortOrder = 'asc' } = options;
    if (sortBy && !SORTABLE.includes(sortBy)) throw new Error(errorSortColumn(sortBy, SORTABLE));
    const rows = this.rows(options.period).filter(matches(options));
    return rows.sort((a, b) => (sortBy ? byColumn(a, b, sortBy, sortOrder) : 0) || byAccount(a, b));
  }

  private lastDay(period: DateRange | undefined): string {
    const today = localDate(this.now());
    return period && period.to < today ? period.to : today;
  }

  private rows(period: DateRange | undefined): BalanceCheckRow[] {
    const lastDay = this.lastDay(period);
    const accounts = new Map(this.accounts.list({ size: ALL_ROWS }).items.map((account) => [account.id, account]));
    const latest = this.latestWritten(lastDay);
    const held = this.heldOn([...[...latest.values()].map((written) => written.date), lastDay]);
    const keys = new Map<string, { accountId: number; currency: string }>();
    for (const item of held.get(lastDay)!.values())
      keys.set(heldKey(item), { accountId: item.account_id, currency: item.original_currency });
    for (const [key, { accountId, currency }] of latest) keys.set(key, { accountId, currency });
    const stretches = this.stretchesLookup(
      accounts,
      this.ownStatementsByAccount(accounts),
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

  private ownStatementsByAccount(accounts: Map<number, AccountListRow>): Map<number, StatementPeriodRow[]> {
    const periods = new Map<number, StatementPeriodRow[]>();
    for (const statement of this.ownStatements(this.statements.find({}), (accountId) => accounts.get(accountId)))
      periods.set(statement.account_id, [...(periods.get(statement.account_id) ?? []), statement]);
    return periods;
  }

  private stretchesLookup(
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

  private ownStatements(
    statements: StatementPeriodRow[],
    accountOf: (accountId: number) => AccountListRow | undefined,
  ): StatementPeriodRow[] {
    const institutions = new Map(this.imports.find({}).map((item) => [item.id, item.institution_id]));
    return statements.filter(
      (statement) => institutions.get(statement.import_id) === accountOf(statement.account_id)?.institution_id,
    );
  }

  private latestWritten(lastDay: string) {
    const records = this.written.export({ selection: { ranges: [{ column: 'date', lte: lastDay }] }, sort: [] });
    const latest = new Map<string, { accountId: number; currency: string; date: string; sum: number }>();
    for (const { account_id, original_currency, original_amount, date } of records) {
      const key = accountCurrencyKey(account_id, original_currency);
      const found = latest.get(key);
      if (found && found.date > date) continue;
      const before = found?.date === date ? found.sum : 0;
      latest.set(key, { accountId: account_id, currency: original_currency, date, sum: before + original_amount });
    }
    return latest;
  }
}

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

function firstTransactionOf(held: Iterable<HeldBalance>, accountId: number): string | undefined {
  const [first] = [...held]
    .flatMap((item) => (item.account_id === accountId && item.first_transaction ? [item.first_transaction] : []))
    .sort((a, b) => a.localeCompare(b));
  return first;
}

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

function stretchesOf(days: DateRange, statements: StatementPeriodRow[]): Stretch[] {
  const inside = statements
    .flatMap((statement) => {
      const part = overlap({ from: statement.period_from, to: statement.period_to }, days);
      return part ? [{ ...part, import_id: statement.import_id }] : [];
    })
    .sort((a, b) => a.from.localeCompare(b.from) || a.import_id - b.import_id);
  const stretches: Stretch[] = [];
  let firstUncoveredDay = days.from;
  for (const { from, to, import_id } of inside) {
    const last: Stretch | undefined = stretches[stretches.length - 1];
    if (last && from <= firstUncoveredDay) {
      if (!last.imports.includes(import_id)) last.imports.push(import_id);
      if (to >= firstUncoveredDay) {
        last.to = to;
        firstUncoveredDay = addDays(to, 1);
      }
      continue;
    }
    if (from > firstUncoveredDay)
      stretches.push({ from: firstUncoveredDay, to: addDays(from, -1), covered: false, imports: [] });
    stretches.push({ from, to, covered: true, imports: [import_id] });
    firstUncoveredDay = addDays(to, 1);
  }
  if (firstUncoveredDay <= days.to)
    stretches.push({ from: firstUncoveredDay, to: days.to, covered: false, imports: [] });
  return stretches;
}

function coverageOf(stretches: Stretch[]): StatementCoverage {
  if (stretches.every((stretch) => stretch.covered)) return 'covered';
  return stretches.some((stretch) => stretch.covered) ? 'partly' : 'none';
}

const heldKey = (item: HeldBalance) => accountCurrencyKey(item.account_id, item.original_currency);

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

function byAccount(a: BalanceCheckRow, b: BalanceCheckRow): number {
  return (
    NAME_ORDER.compare(a.institution_name, b.institution_name) ||
    a.institution_id - b.institution_id ||
    NAME_ORDER.compare(a.account_name, b.account_name) ||
    a.account_id - b.account_id ||
    a.currency.localeCompare(b.currency)
  );
}

function byColumn(a: BalanceCheckRow, b: BalanceCheckRow, column: BalanceCheckSort, order: SortOrder): number {
  const direction = order === 'asc' ? 1 : -1;
  if (column === 'institution_name' || column === 'account_name')
    return direction * NAME_ORDER.compare(a[column], b[column]);
  const [x, y] = [a[column], b[column]];
  if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
  if (column === 'coverage')
    return direction * (COVERAGE_DEGREES[x as StatementCoverage] - COVERAGE_DEGREES[y as StatementCoverage]);
  return direction * (typeof x === 'number' ? x - (y as number) : x.localeCompare(y as string));
}
