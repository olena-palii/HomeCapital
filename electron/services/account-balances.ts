import type { AccountType, balancesView, ReadRepository } from '@db';
import type { RateLookup, UnconvertedSummary } from './core';
import { CASH_INSTITUTION_ID } from './institutions';
import type { RateService } from './rates';

/** What one account held in one original currency on a day. */
export type AccountBalance = {
  account_id: number;
  account: string;
  last_four: string | null;
  account_type: AccountType;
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
  /** The date of the records used. */
  date: string;
};

/** What every account held on a day. */
export type AccountBalances = {
  as_of: string;
  /** By institution, account, then currency. */
  items: AccountBalance[];
  banks: number;
  cash: number;
  total: number;
  /** The records whose currency has no rate into the report currency on the day: counted as 0. */
  unconverted: UnconvertedSummary;
};

/** A record of a balance of the balances view, with its account and institution. */
export type BalanceViewRow = (typeof balancesView)['$inferSelect'];

/** A record of a balance as the rule reads it. */
type Row = Pick<
  BalanceViewRow,
  | 'id'
  | 'date'
  | 'account_id'
  | 'original_amount'
  | 'original_currency'
  | 'institution_id'
  | 'institution_name'
  | 'account_name'
  | 'account_type'
  | 'last_four'
  | 'account_currency'
>;

/**
 * What an account held on a day, the one place of the rule every report reads. Reads only, through the balances and
 * the stored rates; the caller checks the report currency.
 */
export class AccountBalanceService {
  constructor(
    private readonly view: ReadRepository<BalanceViewRow>,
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
   * What every account held on several days, in one read of the balances.
   * @param days - the days, in any order.
   * @param currency - a default currency the caller has checked.
   * @returns what `on` gives for each day, oldest first.
   */
  onDays(days: string[], currency: string): AccountBalances[] {
    if (days.length === 0) return [];
    const sorted = [...new Set(days)].sort((a, b) => a.localeCompare(b));
    const rows = this.view.export({
      selection: {
        filter: { currency },
        ranges: [{ column: 'date', gte: `${Number(sorted[0].slice(0, 4)) - 1}-01-01`, lte: sorted[sorted.length - 1] }],
      },
      sort: [
        { column: 'date', order: 'asc' },
        { column: 'id', order: 'asc' },
      ],
    });
    const byAccount = new Map<number, Row[]>();
    for (const row of rows) {
      const list = byAccount.get(row.account_id) ?? [];
      list.push(row);
      byAccount.set(row.account_id, list);
    }
    const rates = this.rates.storedRates(true);
    return sorted.map((day) => balancesOn([...byAccount.values()], day, currency, rates));
  }
}

/**
 * What every account held on a day, by the rule of one account and original currency.
 * @param accounts - the records of each account, oldest first.
 * @param day - the day.
 * @param currency - the report currency.
 * @param rates - the stored rates.
 */
function balancesOn(accounts: Row[][], day: string, currency: string, rates: RateLookup): AccountBalances {
  const year = Number(day.slice(0, 4));
  const missing = new Set<string>();
  let unconverted = 0;
  const latest = accounts.flatMap((records) => {
    const held = latestOfYear(records, day);
    return held.length > 0 ? held : latestOfYear(records, `${year - 1}-12-31`);
  });
  const items = latest.map(({ date, rows: records }) => {
    const [first] = records;
    const original_amount = records.reduce((sum, record) => sum + record.original_amount, 0);
    const rate = rates.rate(first.original_currency, currency, day);
    if (!rate) {
      unconverted += records.length;
      missing.add(first.original_currency);
    }
    return {
      account_id: first.account_id,
      account: first.account_name,
      last_four: first.last_four,
      account_type: first.account_type,
      account_currency: first.account_currency,
      institution_id: first.institution_id,
      institution: first.institution_name,
      kind: first.institution_id === CASH_INSTITUTION_ID ? ('cash' as const) : ('bank' as const),
      original_currency: first.original_currency,
      original_amount,
      amount: rate ? original_amount * rate.rate : 0,
      date,
    };
  });
  items.sort(
    (a, b) =>
      a.institution.localeCompare(b.institution) ||
      a.institution_id - b.institution_id ||
      a.account.localeCompare(b.account) ||
      a.account_id - b.account_id ||
      a.original_currency.localeCompare(b.original_currency),
  );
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

/**
 * The records of an account that hold on a day: per original currency, those of its latest date in the year of the
 * day and not after the day.
 * @param records - the records of one account, oldest first.
 * @param day - the day.
 * @returns per original currency the date and its records; empty when the year has no record up to the day.
 */
function latestOfYear(records: Row[], day: string): { date: string; rows: Row[] }[] {
  const from = `${day.slice(0, 4)}-01-01`;
  const latest = new Map<string, { date: string; rows: Row[] }>();
  for (const row of records) {
    if (row.date < from || row.date > day) continue;
    const found = latest.get(row.original_currency);
    if (found?.date === row.date) found.rows.push(row);
    else latest.set(row.original_currency, { date: row.date, rows: [row] });
  }
  return [...latest.values()];
}
