import type { AccountStatus, InstitutionKind, ReadRepository, transactions } from '@db';
import type { AccountListRow, AccountService } from './accounts';
import type { RateLookup, UnconvertedSummary } from './core';
import { CASH_INSTITUTION_ID } from './institutions';
import type { RateService } from './rates';

export type AccountBalance = {
  account_id: number;
  account: string;
  account_number: string | null;
  iban: string | null;
  account_currency: string | null;
  institution_id: number;
  institution: string;
  kind: 'bank' | 'cash';
  original_currency: string;
  original_amount: number;
  amount: number;
  date: string;
};

export type HeldBalance = Omit<AccountBalance, 'amount'> & {
  institution_kind: InstitutionKind;
  account_status: AccountStatus;
  first_transaction: string | null;
  last_transaction: string | null;
};

export type AccountBalances = {
  as_of: string;
  items: AccountBalance[];
  banks: number;
  cash: number;
  total: number;
  unconverted: UnconvertedSummary;
};

export type TransactionRow = (typeof transactions)['$inferSelect'];

type DailySum = { date: string; sum: number };

type Ledger = {
  account: AccountListRow;
  currency: string;
  start: { date: string; amount: number } | undefined;
  days: DailySum[];
  prefixSums: number[];
};

const ALL_ROWS = Number.MAX_SAFE_INTEGER;

const CRYPTO_DECIMAL_PLACES = 8;
const CRYPTO_SCALE = 10 ** CRYPTO_DECIMAL_PLACES;

const withoutFloatError = (sum: number) => Math.round(sum * CRYPTO_SCALE) / CRYPTO_SCALE || 0;

export class AccountBalanceService {
  constructor(
    private readonly accounts: AccountService,
    private readonly transactions: ReadRepository<TransactionRow>,
    private readonly rates: RateService,
  ) {}

  on(day: string, currency: string): AccountBalances {
    return this.onDays([day], currency)[0];
  }

  onDays(days: string[], currency: string): AccountBalances[] {
    const sorted = [...new Set(days)].sort((a, b) => a.localeCompare(b));
    const rates = this.rates.storedRates(true);
    return this.heldOnDays(sorted).map((held, index) => convertBalances(held, sorted[index], currency, rates));
  }

  held(day: string): HeldBalance[] {
    return this.heldOnDays([day])[0];
  }

  heldOnDays(distinctDaysOldestFirst: string[]): HeldBalance[][] {
    if (distinctDaysOldestFirst.length === 0) return [];
    const ledgers = this.ledgers(distinctDaysOldestFirst[distinctDaysOldestFirst.length - 1]);
    return distinctDaysOldestFirst.map((day) => ledgers.flatMap((ledger) => heldBy(ledger, day) ?? []));
  }

  private ledgers(lastDay: string): Ledger[] {
    const accounts = this.accounts.list({ size: ALL_ROWS }).items;
    const byKey = new Map<string, Ledger>();
    const ledger = (account: AccountListRow, currency: string) => {
      const key = `${account.id} ${currency}`;
      const found = byKey.get(key) ?? { account, currency, start: undefined, days: [], prefixSums: [] };
      byKey.set(key, found);
      return found;
    };
    for (const account of accounts)
      for (const start of account.start_balances) ledger(account, start.currency).start = start;
    const byId = new Map(accounts.map((account) => [account.id, account]));
    const sums = this.transactions.sum({
      ranges: [{ column: 'date', lte: lastDay }],
      column: 'original_amount',
      groupBy: ['account_id', 'original_currency', 'date'],
    });
    for (const row of sums)
      ledger(byId.get(row.account_id)!, row.original_currency).days.push({ date: row.date, sum: row.sum ?? 0 });
    for (const entry of byKey.values()) {
      entry.days.sort((a, b) => a.date.localeCompare(b.date));
      entry.prefixSums = [0];
      for (const { sum } of entry.days) entry.prefixSums.push(entry.prefixSums[entry.prefixSums.length - 1] + sum);
    }
    return [...byKey.values()].sort(
      (a, b) =>
        a.account.institution_name.localeCompare(b.account.institution_name) ||
        a.account.institution_id - b.account.institution_id ||
        a.account.name.localeCompare(b.account.name) ||
        a.account.id - b.account.id ||
        a.currency.localeCompare(b.currency),
    );
  }
}

function heldBy(ledger: Ledger, day: string): HeldBalance | undefined {
  const { account, currency, start, days } = ledger;
  const upTo = partitionPoint(days, (entry) => entry.date <= day);
  const started = start !== undefined && start.date <= day;
  const last = upTo > 0 ? days[upTo - 1].date : null;
  const date = last ?? (started ? start.date : undefined);
  if (date === undefined) return undefined;
  const amount = amountOn(ledger, day, upTo);
  return {
    account_id: account.id,
    account: account.name,
    account_number: account.account_number,
    iban: account.iban,
    account_currency: account.currency,
    account_status: account.status,
    institution_id: account.institution_id,
    institution: account.institution_name,
    institution_kind: account.institution_kind,
    kind: account.institution_id === CASH_INSTITUTION_ID ? 'cash' : 'bank',
    original_currency: currency,
    original_amount: withoutFloatError(amount),
    date,
    first_transaction: upTo > 0 ? days[0].date : null,
    last_transaction: last,
  };
}

function amountOn({ start, days, prefixSums }: Ledger, day: string, upTo: number): number {
  if (start === undefined) return prefixSums[upTo];
  const beforeStartBalance = day < start.date;
  if (beforeStartBalance) return 0;
  return start.amount + prefixSums[upTo] - prefixSums[partitionPoint(days, (entry) => entry.date < start.date)];
}

function partitionPoint<T>(entries: T[], holdsThenFails: (entry: T) => boolean): number {
  let low = 0;
  let high = entries.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (holdsThenFails(entries[middle])) low = middle + 1;
    else high = middle;
  }
  return low;
}

function convertBalances(held: HeldBalance[], day: string, currency: string, rates: RateLookup): AccountBalances {
  const missing = new Set<string>();
  let unconverted = 0;
  const items = held.map((balance): AccountBalance => {
    const { account_status, institution_kind, first_transaction, last_transaction, ...item } = balance;
    void account_status;
    void institution_kind;
    void first_transaction;
    void last_transaction;
    const rate = rates.rate(item.original_currency, currency, day);
    if (!rate) {
      unconverted += 1;
      missing.add(item.original_currency);
    }
    return { ...item, amount: rate ? item.original_amount * rate.rate : 0 };
  });
  const sum = (kind: AccountBalance['kind']) =>
    items.filter((item) => item.kind === kind).reduce((total, item) => total + item.amount, 0);
  const banks = sum('bank');
  const cash = sum('cash');
  return {
    as_of: day,
    items,
    banks,
    cash,
    total: banks + cash,
    unconverted: { count: unconverted, currencies: [...missing].sort((a, b) => a.localeCompare(b)) },
  };
}
