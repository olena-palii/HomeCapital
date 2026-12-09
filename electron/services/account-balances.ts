import type { AccountStatus, InstitutionKind, ReadRepository, transactions } from '@db';
import type { AccountListRow, AccountService } from './accounts';
import type { RateLookup, UnconvertedSummary } from './core';
import { CASH_INSTITUTION_ID } from './institutions';
import type { RateService } from './rates';

/** What one account held in one original currency on a day. */
export type AccountBalance = {
  account_id: number;
  account: string;
  account_number: string | null;
  iban: string | null;
  /** The currency of the account; null for a multi-currency account. */
  account_currency: string | null;
  institution_id: number;
  institution: string;
  /** `cash` for an account of the institution Cash; `bank` for every other account. */
  kind: 'bank' | 'cash';
  original_currency: string;
  original_amount: number;
  /** Converted at the rate of the day asked; 0 without a rate. */
  amount: number;
  /** The date of the last transaction up to the day; of the start balance without one. */
  date: string;
};

/** What one account held in one currency on a day, not converted. */
export type HeldBalance = Omit<AccountBalance, 'amount'> & {
  institution_kind: InstitutionKind;
  account_status: AccountStatus;
  /** The date of the first transaction up to the day; null without one. */
  first_transaction: string | null;
  /** The date of the last transaction up to the day; null without one. */
  last_transaction: string | null;
};

/** What every account held on a day. */
export type AccountBalances = {
  as_of: string;
  /** By institution, account, then currency. */
  items: AccountBalance[];
  banks: number;
  cash: number;
  total: number;
  /** The items whose currency has no rate into the report currency on the day: counted as 0. */
  unconverted: UnconvertedSummary;
};

/** A transaction as the rule reads it. */
export type TransactionRow = (typeof transactions)['$inferSelect'];

/** What the transactions of one account and currency added on one date of the bank. */
type Day = { date: string; sum: number };

/** One account and currency: its start balance, when it has one, and what its transactions added. */
type Ledger = {
  account: AccountListRow;
  currency: string;
  start: { date: string; amount: number } | undefined;
  /** Oldest first. */
  days: Day[];
  /** The running sums of `days`: at `i`, what the first `i` of them added. */
  sums: number[];
};

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

/** A sum without the noise adding decimals leaves; crypto amounts keep their 8 places. */
const withoutFloatError = (sum: number) => Math.round(sum * 1e8) / 1e8 || 0;

/**
 * What an account held on a day, the one place of the rule: its start balance of a currency plus its transactions of
 * that currency from the date of the start balance to the day; without a start balance, all of them from 0. Reads
 * only, through the accounts, the transactions, and the stored rates; the caller checks the report currency.
 */
export class AccountBalanceService {
  constructor(
    private readonly accounts: AccountService,
    private readonly transactions: ReadRepository<TransactionRow>,
    private readonly rates: RateService,
  ) {}

  /**
   * What every account held on a day.
   * @param day - the day.
   * @param currency - a default currency the caller has checked.
   */
  on(day: string, currency: string): AccountBalances {
    return this.onDays([day], currency)[0];
  }

  /**
   * What every account held on several days, in one read of the transactions.
   * @param days - the days, in any order.
   * @param currency - a default currency the caller has checked.
   * @returns what `on` gives for each day, oldest first.
   */
  onDays(days: string[], currency: string): AccountBalances[] {
    const sorted = [...new Set(days)].sort((a, b) => a.localeCompare(b));
    const rates = this.rates.storedRates(true);
    return this.heldOnDays(sorted).map((held, index) => converted(held, sorted[index], currency, rates));
  }

  /**
   * Every account and currency with what it held on a day, in no currency but its own.
   * @param day - the day.
   * @returns by institution, account, then currency.
   */
  held(day: string): HeldBalance[] {
    return this.heldOnDays([day])[0];
  }

  /**
   * What `held` gives for several days, in one read of the transactions.
   * @param days - the days, each once, oldest first.
   * @returns one list per day, in the order of the days.
   */
  heldOnDays(days: string[]): HeldBalance[][] {
    if (days.length === 0) return [];
    const ledgers = this.ledgers(days[days.length - 1]);
    return days.map((day) => ledgers.flatMap((ledger) => heldBy(ledger, day) ?? []));
  }

  /**
   * Every account and currency that has a start balance or a transaction, by institution, account, then currency.
   * @param lastDay - transactions after it are not read.
   */
  private ledgers(lastDay: string): Ledger[] {
    const accounts = this.accounts.list({ size: ALL }).items;
    const byKey = new Map<string, Ledger>();
    const ledger = (account: AccountListRow, currency: string) => {
      const key = `${account.id} ${currency}`;
      const found = byKey.get(key) ?? { account, currency, start: undefined, days: [], sums: [] };
      byKey.set(key, found);
      return found;
    };
    for (const account of accounts)
      for (const start of account.start_balances) ledger(account, start.currency).start = start;
    const byId = new Map(accounts.map((account) => [account.id, account]));
    const sums = this.transactions.sum({
      ranges: [{ column: 'bank_date', lte: lastDay }],
      column: 'original_amount',
      groupBy: ['account_id', 'original_currency', 'bank_date'],
    });
    for (const row of sums)
      ledger(byId.get(row.account_id)!, row.original_currency).days.push({ date: row.bank_date, sum: row.sum ?? 0 });
    for (const entry of byKey.values()) {
      entry.days.sort((a, b) => a.date.localeCompare(b.date));
      entry.sums = [0];
      for (const { sum } of entry.days) entry.sums.push(entry.sums[entry.sums.length - 1] + sum);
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

/**
 * What an account held in one currency on a day.
 * @returns undefined when it has neither a start balance nor a transaction on or before the day.
 */
function heldBy({ account, currency, start, days, sums }: Ledger, day: string): HeldBalance | undefined {
  const upTo = countBefore(days, (entry) => entry.date <= day);
  const started = start !== undefined && start.date <= day;
  const last = upTo > 0 ? days[upTo - 1].date : null;
  const date = last ?? (started ? start.date : undefined);
  if (date === undefined) return undefined;
  let amount = 0;
  // Before the date of its start balance an account holds 0.
  if (start === undefined) amount = sums[upTo];
  else if (started) amount = start.amount + sums[upTo] - sums[countBefore(days, (entry) => entry.date < start.date)];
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

/**
 * How many entries at the start of a list hold a test that never holds again after it first fails.
 * @param entries - the list, ordered by what is tested.
 * @param holds - the test.
 */
function countBefore<T>(entries: T[], holds: (entry: T) => boolean): number {
  let low = 0;
  let high = entries.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (holds(entries[middle])) low = middle + 1;
    else high = middle;
  }
  return low;
}

/**
 * What every account held on a day, converted into the report currency at the rates of that day.
 * @param held - the balances of the day.
 * @param day - the day.
 * @param currency - the report currency.
 * @param rates - the stored rates.
 */
function converted(held: HeldBalance[], day: string, currency: string, rates: RateLookup): AccountBalances {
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
