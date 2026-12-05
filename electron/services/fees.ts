import type { ReadRepository } from '@db';
import { errorFollows, errorNotFound, percentage } from './core';
import type { DateRange, Issue, RateLookup, Result, UnconvertedSummary } from './core';
import type { AccountService } from './accounts';
import type { CommissionListRow, CommissionService } from './commissions';
import type { DividendService } from './dividends';
import { errorNotWithheld, FEE_RECORD_COLUMNS, FEE_RECORD_TABLES, linkOf } from './fee-links';
import type { FeeLink, FeeRecord, FeeRecordsSource, FeeRecordTable } from './fee-links';
import type { IncomeCategoryService } from './income-categories';
import type { IncomeService } from './incomes';
import type { InvestmentService } from './investments';
import type { CryptoInvestmentService } from './crypto-investments';
import type { CryptoCurrencyService } from './crypto-currencies';
import type { RateService } from './rates';
import { EXTERNAL } from './record-accounts';
import type { StockService } from './stocks';
import type { TaxListRow, TaxService } from './taxes';
import type { TransferDto, TransferFeesSource, TransferService } from './transfers';

/** The two kinds of fees, by the name of their service. */
export type FeeKind = 'commissions' | 'taxes';
const FEE_KINDS: FeeKind[] = ['commissions', 'taxes'];

/** The column of a link file that holds the row of the fee. */
const LINK_COLUMNS: Record<FeeKind, string> = { commissions: 'commission_row', taxes: 'tax_row' };

/** What a record was charged: a commission, a tax, or the hidden fee of a transfer. */
export type FeeItem = {
  /** `hidden` is worked out, has no id, and is never unlinked. */
  kind: 'commission' | 'tax' | 'hidden';
  id: number | null;
  date: string;
  original_amount: number;
  original_currency: string;
  /** The type of the commission or of the tax; none for `hidden`. */
  type: string | null;
  description: string | null;
  /** True for a refund linked to its original: it is charged on the record of that original, and is not unlinked here. */
  follows: boolean;
  /** True for a commission or a tax taken before the money reached any account; never for `hidden`. */
  external: boolean;
};

/** The fees of a record. */
export type RecordFees = {
  items: FeeItem[];
  /** The fees against the amount of the record, 0-100 and more, in the currency asked for; null when it cannot be worked out. */
  percent: number | null;
};

/** What the External charges took from each record, in one currency, and what of them has no rate. */
export type ExternalAdjustments = { adjustments: Map<number, number>; unconverted: UnconvertedSummary };

/** What the taxes linked to each record took, in one currency, and what of them has no rate. */
export type LinkedTaxes = { taxes: Map<number, number>; unconverted: UnconvertedSummary };

/** The External adjustments and the linked taxes of records, and the fees of either without a rate, each once. */
export type LinkedCharges = {
  adjustments: Map<number, number>;
  taxes: Map<number, number>;
  unconverted: UnconvertedSummary;
  /** By record id, the original currency of every fee linked to it without a rate; a record with none left out. */
  unconverted_by: Map<number, string[]>;
};

/** The hidden fee of one transfer in a report currency. */
export type TransferHiddenFee = {
  transfer_id: number;
  /** The received date. */
  date: string;
  /** The institution of the account that received. */
  institution_id: number;
  account_id: number;
  amount: number;
  original_amount: number;
  original_currency: string;
};

/** The hidden fees of the transfers of a period. */
export type TransferHiddenFees = { items: TransferHiddenFee[]; total: number; unconverted: UnconvertedSummary };

/** A commission or a tax of investing in a report currency, with the record it is linked to. */
export type InvestmentFee = {
  kind: 'commission' | 'tax';
  id: number;
  date: string;
  /** 0 without a rate. */
  amount: number;
  /** As recorded: below zero for a refund or a return. */
  original_amount: number;
  original_currency: string;
  /** Whether it has a rate into the report currency. */
  converted: boolean;
  investment_id: number | null;
  dividend_id: number | null;
  /** The institution of a commission; none for a tax. */
  institution_id: number | null;
  account_id: number | null;
  external: boolean;
};

/** The fees of investing of a period, and those of them without a rate. */
export type InvestmentFees = { items: InvestmentFee[]; unconverted: UnconvertedSummary };

/** The services of the fees and of the records they are charged on, and those that name a record. */
export type FeeServices = {
  commissions: CommissionService;
  taxes: TaxService;
  incomes: IncomeService;
  transfers: TransferService;
  investments: InvestmentService;
  crypto_investments: CryptoInvestmentService;
  dividends: DividendService;
  incomeCategories: IncomeCategoryService;
  stocks: StockService;
  cryptoCurrencies: CryptoCurrencyService;
  accounts: AccountService;
  rates: RateService;
};

/** The converted views of the fees: what the External charges and the linked taxes of many records are read from. */
export type FeeViews = {
  commissions: ReadRepository<CommissionListRow>;
  taxes: ReadRepository<TaxListRow>;
};

/** The columns of a fee view that the External charges and the linked taxes are read from. */
type ViewFeeRow = Pick<
  TaxListRow,
  'id' | 'date' | 'original_amount' | 'original_currency' | 'external' | 'currency' | 'amount'
> & { income_id: number | null; dividend_id: number | null };

/** The columns of a fee view that the fees linked to a transfer are read from. */
type TransferFeeRow = Pick<
  TaxListRow,
  'id' | 'date' | 'original_amount' | 'original_currency' | 'type' | 'description' | 'refund_of_id' | 'external'
> & { currency: string; transfer_id: number | null };

/** Page size that lists every row. */
const ALL = Number.MAX_SAFE_INTEGER;

/** What a table is called in messages. */
const INVALID_RECORD = (value: unknown) => `Invalid record: ${String(value)}`;

/** A date, an amount, and a currency: a side of a transfer, or a record with one amount. */
type Part = { date: string; amount: number; currency: string };

const round2 = (value: number) => Math.round(value * 100) / 100;

/** The smallest hidden fee that is a loss, in the received currency. */
const MIN_LOSS = 0.01;

/** How many ids one read takes at most: a list of ids is one SQL variable each, and SQLite limits them. */
const IDS_PER_READ = 500;

/**
 * Ids in parts of `IDS_PER_READ` at most.
 * @param ids - the ids.
 * @returns the parts; none for no ids.
 */
function chunked(ids: number[]): number[][] {
  const parts: number[][] = [];
  for (let i = 0; i < ids.length; i += IDS_PER_READ) parts.push(ids.slice(i, i + IDS_PER_READ));
  return parts;
}

/** Above this many records one read of every linked fee is faster than reads by id: measured to cross near 5,600. */
const ONE_PASS_IDS = 4000;

/**
 * Above this many transfers one read of every fee linked to a transfer is faster than reads by id: measured on 10
 * years with 2,500 such fees, 7 ms per 500 transfers against 19 ms for one read.
 */
const ONE_PASS_TRANSFERS = 1500;

/** A fee is small against an amount when it is below this share of it: such pairs come first among candidates. */
const SMALL_SHARE = 0.1;

/** A tax is taken from what was received and is below this share of it: only such pairs are candidates. */
const TAX_SHARE = 0.5;

/** The tables whose records have a whole amount: what was paid before anything was taken outside the accounts. */
const WHOLE_TABLES: readonly FeeRecordTable[] = ['incomes', 'dividends'];

/** The share a fee of each kind is measured against. */
const SHARES: Record<FeeKind, number> = { commissions: SMALL_SHARE, taxes: TAX_SHARE };

/** How many rows a search reads at most before it keeps those that fit the record: its cost does not grow with the data. */
const SEARCH_READ = 1000;

/** How many candidates a search gives at most. */
const SEARCH_LIMIT = 100;

/** The list of a fee service or of a record service, as the candidates read it. */
type Lister<TRow> = { list(options: object): { items: TRow[] } };

/**
 * What a record was charged, and the linking of a commission or a tax and its record from both ends. It is the
 * only place that knows the pairs of a fee and a record.
 */
export class FeeService implements FeeRecordsSource, TransferFeesSource {
  constructor(
    private readonly services: FeeServices,
    private readonly views: FeeViews,
  ) {
    services.commissions.setRecordsSource(this);
    services.taxes.setRecordsSource(this);
    services.transfers.setFeesSource(this);
  }

  /** Whether the table has a record of this id. */
  has(table: FeeRecordTable, id: number): boolean {
    return this.services[table].get(id) !== null;
  }

  /** The records of these ids, by id; an id of no record is left out. */
  recordsOf(table: FeeRecordTable, ids: number[]): Map<number, FeeRecord> {
    return new Map(this.describedOf(table, ids).map(({ record }) => [record.id, record]));
  }

  /**
   * The commissions and the taxes linked to a record, and for a transfer its hidden fee.
   * @param table - the table of the record.
   * @param id - the id of the record.
   * @param currency - the currency the percent is worked out in.
   * @returns the items in order and the percent, or the not found issue.
   */
  of(table: FeeRecordTable, id: number, currency?: string): Result<RecordFees> {
    const issues = this.recordIssues(table, id);
    if (issues.length > 0) return { ok: false, issues };
    const record = this.record(table, id) as FeeRecord;
    const transfer = table === 'transfers' ? this.services.transfers.get(id) : null;
    const filter = { [FEE_RECORD_COLUMNS[table]]: [id], size: ALL };
    const linked = (kind: 'commission' | 'tax', rows: FeeRow[]): FeeItem[] => rows.map((row) => feeItem(kind, row));
    const charged = [
      ...linked('commission', this.services.commissions.list(filter).items),
      ...linked('tax', this.services.taxes.list(filter).items),
    ];
    const hidden = transfer ? this.hiddenFee(transfer, charged) : null;
    const items = [...charged, ...(hidden ? [hidden] : [])];
    const [sent, received] = transfer ? [transfer.sent_currency, transfer.received_currency] : [null, null];
    /** On one date: the currency of the sent side, the hidden fee, the currency of the received side, any other. */
    const rank = (item: FeeItem) => {
      if (item.kind === 'hidden') return 1;
      if (item.original_currency === sent) return 0;
      return item.original_currency === received ? 2 : 3;
    };
    const kinds = ['commission', 'tax', 'hidden'];
    items.sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        rank(a) - rank(b) ||
        kinds.indexOf(a.kind) - kinds.indexOf(b.kind) ||
        (a.id ?? 0) - (b.id ?? 0),
    );
    return {
      ok: true,
      data: { items, percent: this.percent(items, record.parts[0], currency, WHOLE_TABLES.includes(table)) },
    };
  }

  /**
   * What the External charges took from records: per record, the sum of the commissions and the taxes linked to it
   * that were taken before the money reached any account, with an amount above 0, each converted at its own date.
   * The whole amount of a record is its converted amount plus its adjustment. The fees are read once for all.
   * @param table - incomes or dividends.
   * @param recordIds - the ids of the records.
   * @param currency - a default currency the caller has checked.
   * @returns the adjustment by record id, a record without External charges left out, and the charges without a
   * rate, counted as 0.
   */
  externalAdjustments(table: 'incomes' | 'dividends', recordIds: number[], currency: string): ExternalAdjustments {
    const { adjustments, unconverted } = this.linkedCharges(table, recordIds, currency, 'external');
    return { adjustments, unconverted };
  }

  /**
   * The taxes linked to records: per record, the sum of the taxes linked to it, External or on an account, returns
   * with their sign, each converted at its own date. The taxes are read once for all the records.
   * @param table - incomes or dividends.
   * @param recordIds - the ids of the records.
   * @param currency - a default currency the caller has checked.
   * @returns the taxes by record id, a record without linked taxes left out, and the taxes without a rate, counted
   * as 0.
   */
  linkedTaxes(table: 'incomes' | 'dividends', recordIds: number[], currency: string): LinkedTaxes {
    const { taxes, unconverted } = this.linkedCharges(table, recordIds, currency, 'taxes');
    return { taxes, unconverted };
  }

  /**
   * The External adjustments and the linked taxes of records in one read, by the rules of `externalAdjustments`
   * and `linkedTaxes`: an External tax is in both, and a fee without a rate is counted once in `unconverted` and named
   * by its record in `unconverted_by`.
   * @param table - incomes or dividends.
   * @param recordIds - the ids of the records.
   * @param currency - a default currency the caller has checked.
   * @param only - the External charges or the linked taxes alone; both by default.
   */
  linkedCharges(
    table: 'incomes' | 'dividends',
    recordIds: number[],
    currency: string,
    only?: 'external' | 'taxes',
  ): LinkedCharges {
    const adjustments = new Map<number, number>();
    const taxes = new Map<number, number>();
    const missing = new Set<string>();
    const unconverted_by = new Map<number, string[]>();
    let count = 0;
    const column = FEE_RECORD_COLUMNS[table];
    const add = (sums: Map<number, number>, id: number, amount: number) => sums.set(id, (sums.get(id) ?? 0) + amount);
    // Commissions only ever count as External charges; taxes as linked taxes, and as External charges when they are.
    const kinds: FeeKind[] = only === 'taxes' ? ['taxes'] : FEE_KINDS;
    for (const kind of kinds) {
      const externalOnly = kind === 'commissions' || only === 'external';
      // Summed by the database per record and per what tells an External charge, without what a listed fee shows of
      // its record and its account.
      const view = this.views[kind] as unknown as ReadRepository<ViewFeeRow>;
      const filter = { currency, ...(externalOnly ? { external: true } : {}) };
      const groupBy = [column, 'external', 'original_currency', 'original_amount'] as const;
      const asked = new Set(recordIds);
      const groups =
        recordIds.length > ONE_PASS_IDS
          ? view
              .sum({ filter, notNull: [column], column: 'amount', groupBy })
              .filter((group) => asked.has(group[column] as number))
          : chunked(recordIds).flatMap((ids) =>
              view.sum({ filter, oneOf: [{ column, values: ids }], column: 'amount', groupBy }),
            );
      for (const group of groups) {
        const id = group[column];
        if (typeof id !== 'number') continue;
        const outside = only !== 'taxes' && takenOutside(group);
        const linkedTax = kind === 'taxes' && only !== 'external';
        if (!outside && !linkedTax) continue;
        // The fees of the group without a rate, each counted once.
        for (let n = group.filled; n < group.count; n += 1) {
          count += 1;
          missing.add(group.original_currency);
          const currencies = unconverted_by.get(id) ?? [];
          currencies.push(group.original_currency);
          unconverted_by.set(id, currencies);
        }
        if (outside) add(adjustments, id, group.sum ?? 0);
        if (linkedTax) add(taxes, id, group.sum ?? 0);
      }
    }
    return {
      adjustments,
      taxes,
      unconverted: { count, currencies: [...missing].sort((a, b) => a.localeCompare(b)) },
      unconverted_by,
    };
  }

  /**
   * The fees of investing of a period: the commissions with `investment` set, of every type, linked or not, and the
   * taxes linked to a dividend or to an investment. Each is converted at its own date; refunds and returns keep
   * their sign.
   * @param period - the days of the fees.
   * @param currency - a default currency the caller has checked.
   * @returns the fees by date, commissions first, then by id, and those without a rate, counted as 0.
   */
  investmentFees(period: DateRange, currency: string): InvestmentFees {
    const ranges = [{ column: 'date' as const, gte: period.from, lte: period.to }];
    const sort = [{ column: 'id' as const, order: 'asc' as const }];
    const commissions = this.views.commissions.export({
      selection: { filter: { currency, investment: true }, ranges },
      sort,
    });
    const items: InvestmentFee[] = commissions.map((row) => ({
      kind: 'commission',
      id: row.id,
      date: row.date,
      amount: row.amount ?? 0,
      original_amount: row.original_amount,
      original_currency: row.original_currency,
      converted: row.amount != null,
      investment_id: row.investment_id,
      dividend_id: row.dividend_id,
      institution_id: row.institution_id,
      account_id: row.account_id,
      external: row.external,
    }));
    // A tax of investing is linked to a dividend or to an investment; one linked to nothing is not one.
    const taxes = this.views.taxes.export({
      selection: {
        filter: { currency },
        ranges,
        anyOf: [[{ notNull: ['dividend_id'] }, { notNull: ['investment_id'] }]],
      },
      sort,
    });
    for (const row of taxes)
      items.push({
        kind: 'tax',
        id: row.id,
        date: row.date,
        amount: row.amount ?? 0,
        original_amount: row.original_amount,
        original_currency: row.original_currency,
        converted: row.amount != null,
        investment_id: row.investment_id,
        dividend_id: row.dividend_id,
        institution_id: null,
        account_id: row.account_id,
        external: row.external,
      });
    const missing = new Set<string>();
    let count = 0;
    for (const row of [...commissions, ...taxes])
      if (row.amount == null) {
        count += 1;
        missing.add(row.original_currency);
      }
    const kinds = ['commission', 'tax'];
    items.sort((a, b) => a.date.localeCompare(b.date) || kinds.indexOf(a.kind) - kinds.indexOf(b.kind) || a.id - b.id);
    return { items, unconverted: { count, currencies: [...missing].sort((a, b) => a.localeCompare(b)) } };
  }

  /**
   * The hidden fees of the transfers received in a period, by the rule of `of`. Only a loss counts: a hidden fee of
   * 0.01 or more in the received currency. Each is converted from the received currency at the received date and
   * belongs to the institution of the account that received. The fees linked to the transfers are read once for all.
   * @param period - the days of the received dates.
   * @param currency - a default currency the caller has checked.
   * @returns the items by date, then by transfer, their total, and those without a rate, counted as 0.
   */
  transferHiddenFees(period: DateRange, currency: string): TransferHiddenFees {
    const { transfers, accounts, rates } = this.services;
    const listed = transfers
      .list({ date_from: period.from, date_to: period.to, sides: 'both', size: ALL })
      .items.filter(
        (row) => row.received_date !== null && row.received_date >= period.from && row.received_date <= period.to,
      );
    const ids = listed.map((row) => row.id);
    const charged = new Map<number, FeeItem[]>();
    const add = (kind: 'commission' | 'tax', rows: (FeeRow & { transfer_id?: number | null })[]) => {
      for (const row of rows) {
        if (typeof row.transfer_id !== 'number') continue;
        charged.set(row.transfer_id, [...(charged.get(row.transfer_id) ?? []), feeItem(kind, row)]);
      }
    };
    // Read from the views, one row per fee in the report currency, without what a listed fee shows of its record:
    // by id for few transfers, otherwise every fee linked to a transfer at once.
    const sort = [{ column: 'id' as const, order: 'asc' as const }];
    const asked = new Set(ids);
    const linked = (kind: FeeKind, part?: number[]) => {
      const view = this.views[kind] as unknown as ReadRepository<TransferFeeRow>;
      if (part)
        return view.export({
          selection: { filter: { currency }, oneOf: [{ column: 'transfer_id', values: part }] },
          sort,
        });
      return view
        .export({ selection: { filter: { currency }, notNull: ['transfer_id'] }, sort })
        .filter((row) => asked.has(row.transfer_id as number));
    };
    if (ids.length > ONE_PASS_TRANSFERS) {
      add('commission', linked('commissions'));
      add('tax', linked('taxes'));
    } else
      for (const part of chunked(ids)) {
        add('commission', linked('commissions', part));
        add('tax', linked('taxes', part));
      }
    const institutionOf = new Map(accounts.choices().map((account) => [account.id, account.institution_id]));
    const lookup = rates.storedRates(true);
    const missing = new Set<string>();
    let count = 0;
    const items: TransferHiddenFee[] = [];
    for (const transfer of listed) {
      const hidden = this.hiddenFee(transfer, charged.get(transfer.id) ?? [], lookup);
      if (!hidden || hidden.original_amount < MIN_LOSS || transfer.to_account_id === null) continue;
      const rate = lookup.rate(hidden.original_currency, currency, hidden.date);
      if (!rate) {
        count += 1;
        missing.add(hidden.original_currency);
      }
      items.push({
        transfer_id: transfer.id,
        date: hidden.date,
        institution_id: institutionOf.get(transfer.to_account_id) ?? 0,
        account_id: transfer.to_account_id,
        amount: rate ? hidden.original_amount * rate.rate : 0,
        original_amount: hidden.original_amount,
        original_currency: hidden.original_currency,
      });
    }
    items.sort((a, b) => a.date.localeCompare(b.date) || a.transfer_id - b.transfer_id);
    return {
      items,
      total: items.reduce((sum, item) => sum + item.amount, 0),
      unconverted: { count, currencies: [...missing].sort((a, b) => a.localeCompare(b)) },
    };
  }

  /**
   * The fees linked to nothing that may be of a record, newest first.
   * - Commissions: those with the date and the currency of the record, for a transfer of either side; those below
   *   10% of the amount they matched come first.
   * - Taxes: those with the date and the currency of what a transfer received, or of any other record, and below
   *   50% of that amount.
   * - With a search: the fees the search of its page finds that are dated no earlier than the record was sent, 100
   *   at most, those below the share first: commissions in the currency of a side, of any amount; taxes in the
   *   currency of the amount they are taken from, and not above it.
   * @param kind - commissions or taxes.
   * @param table - the table of the record.
   * @param id - the id of the record.
   * @param search - text to look for in the fees.
   * @returns the fees, or the not found issue of the record.
   */
  candidates(kind: FeeKind, table: FeeRecordTable, id: number, search?: string): Result<FeeItem[]> {
    const issues = this.recordIssues(table, id);
    if (issues.length > 0) return { ok: false, issues };
    const [described] = this.describedOf(table, [id], true);
    const { record } = described;
    const parts = partsFor(kind, described);
    const fees = this.services[kind] as Lister<FeeRow>;
    // Only a fee that was withheld is linked to a record. A refund is not offered: it is charged on the record of
    // the fee it gives back, and takes that record with its link to the fee.
    const unlinked = { linked: false, refund: false, withheld: 'yes' };
    const term = search?.trim();
    const rows = term
      ? fees
          .list({ ...unlinked, search: term, date_from: record.parts[0].date, size: SEARCH_READ })
          .items.filter((row) => searched(kind, partOf(row), described, wholeParts(parts, described, kind, row)))
      : parts
          .flatMap(
            (part) =>
              fees.list({
                ...unlinked,
                date_from: part.date,
                date_to: part.date,
                original_currency: [part.currency],
                size: ALL,
              }).items,
          )
          // Without a search, a fee with an account is offered only to a record on it, or to one without an account.
          .filter((row) => sameAccount(row.account_id, described));
    const small = (row: FeeRow) =>
      isSmall(
        { amount: row.original_amount, currency: row.original_currency },
        wholeParts(parts, described, kind, row),
        SHARES[kind],
      );
    // A tax is a candidate only below its share; a search finds the others too.
    const unique = [...new Map(rows.map((row) => [row.id, row])).values()].filter(
      (row) => kind !== 'taxes' || Boolean(term) || small(row),
    );
    unique.sort((a, b) => Number(small(b)) - Number(small(a)) || b.date.localeCompare(a.date) || b.id - a.id);
    const kept = term ? unique.slice(0, SEARCH_LIMIT) : unique;
    return { ok: true, data: kept.map((row) => feeItem(kind === 'commissions' ? 'commission' : 'tax', row)) };
  }

  /**
   * The records of one table that a fee may be of, by the rule of `candidates` from the other end: for a
   * commission, those with its date and currency, a transfer by either side, those it is below 10% of first; for a
   * tax, those that received on its date and in its currency an amount it is below 50% of. With a search: the
   * records the search of its page finds that `candidates` would offer the fee to, 100 at most. Then the newest.
   * @param kind - commissions or taxes.
   * @param feeId - the id of the fee.
   * @param table - the table to look in.
   * @param search - text to look for in the records.
   * @returns the records, or the not found issue of the fee.
   */
  records(kind: FeeKind, feeId: number, table: FeeRecordTable, search?: string): Result<FeeRecord[]> {
    const fee = this.services[kind].get(feeId);
    if (!fee) return { ok: false, issues: [{ message: errorNotFound(feeId) }] };
    if (!FEE_RECORD_TABLES.includes(table)) return { ok: false, issues: [{ message: INVALID_RECORD(table) }] };
    // A fee that was not withheld takes no record.
    if (!this.takesRecord(kind, feeId)) return { ok: true, data: [] };
    const own = { date: fee.date, amount: fee.original_amount, currency: fee.original_currency };
    const term = search?.trim();
    const dated = { date_from: own.date, date_to: own.date };
    const options = term
      ? { search: term, size: SEARCH_READ }
      : table === 'transfers'
        ? { ...dated, currencies: [own.currency], size: ALL }
        : { ...dated, original_currency: [own.currency], size: ALL };
    const listed = (this.services[table] as Lister<{ id: number }>).list(options).items;
    const matches = (part: Part) => part.date === own.date && part.currency === own.currency;
    // Each record is read once: what the fee is matched with and whether it is small are worked out here, not in
    // every comparison of the filter and of the sort.
    const found = this.describedOf(
      table,
      listed.map((row) => row.id),
      true,
    )
      .map((described) => {
        const parts = partsFor(kind, described);
        const whole = wholeParts(parts, described, kind, fee);
        return { described, parts, whole, small: isSmall(own, whole, SHARES[kind]) };
      })
      .filter(({ described, parts, whole, small }) =>
        term
          ? searched(kind, own, described, whole)
          : parts.some(matches) && (kind !== 'taxes' || small) && sameAccount(fee.account_id, described),
      )
      .sort(
        (a, b) =>
          Number(b.small) - Number(a.small) ||
          b.described.record.parts[0].date.localeCompare(a.described.record.parts[0].date) ||
          b.described.record.id - a.described.record.id,
      )
      .map(({ described }) => described.record);
    return { ok: true, data: term ? found.slice(0, SEARCH_LIMIT) : found };
  }

  /**
   * Links fees to a record, replacing the record each had.
   * @param kind - commissions or taxes.
   * @param feeIds - ids of the fees.
   * @param table - the table of the record.
   * @param id - the id of the record.
   * @returns how many fees were linked, or the not found issue of the record or of a fee.
   */
  link(kind: FeeKind, feeIds: number[], table: FeeRecordTable, id: number): Result<number> {
    const issues = [...this.recordIssues(table, id), ...this.feeIssues(kind, feeIds)];
    if (issues.length > 0) return { ok: false, issues };
    return { ok: true, data: this.services[kind].setRecord(feeIds, { table, id }) };
  }

  /**
   * Leaves fees linked to nothing.
   * @param kind - commissions or taxes.
   * @param feeIds - ids of the fees.
   * @returns how many fees were written, or the not found issue of a fee.
   */
  unlink(kind: FeeKind, feeIds: number[]): Result<number> {
    // Any fee that exists is unlinked, whether it takes a record or not.
    const missing = this.missingIssues(kind, feeIds);
    const issues = missing.length > 0 ? missing : this.followingIssues(kind, feeIds);
    if (issues.length > 0) return { ok: false, issues };
    return { ok: true, data: this.services[kind].setRecord(feeIds, null) };
  }

  /**
   * How many fees the selected records have, for the confirmation of a deletion.
   * @param table - the table of the records.
   * @param selection - explicit id list, or the filter DTO of the list of that table with `excludeIds`.
   * @returns the number of commissions and of taxes.
   */
  counts(table: FeeRecordTable, selection: number[] | object): { commissions: number; taxes: number } {
    if (!FEE_RECORD_TABLES.includes(table)) return { commissions: 0, taxes: 0 };
    const ids = this.services[table].selectedIds(selection);
    if (ids.length === 0) return { commissions: 0, taxes: 0 };
    const filter = { [FEE_RECORD_COLUMNS[table]]: ids, size: 1 };
    return {
      commissions: this.services.commissions.list(filter).total,
      taxes: this.services.taxes.list(filter).total,
    };
  }

  /**
   * The links of the fees of one kind, as the file of all data has them: the row of the fee, the table of its
   * record, and the row of the record. A row number is the place of a row among all rows of its table by id, from
   * 1, as the export of all data writes them.
   * @param kind - commissions or taxes.
   * @returns the header and a row per linked fee, in the order of the fees.
   */
  exportLinks(kind: FeeKind): string[][] {
    const rowOf = (ids: number[]) => new Map([...ids].sort((a, b) => a - b).map((id, index) => [id, index + 1]));
    const feeRows = rowOf(this.services[kind].selectedIds({}));
    const recordRows = new Map<FeeRecordTable, Map<number, number>>();
    const linked = (this.services[kind] as Lister<FeeRow & FeeLink>).list({ size: ALL }).items;
    const rows = linked
      .sort((a, b) => a.id - b.id)
      .flatMap((fee) => {
        const link = linkOf(fee);
        if (!link) return [];
        if (!recordRows.has(link.table)) recordRows.set(link.table, rowOf(this.services[link.table].selectedIds({})));
        const row = recordRows.get(link.table)?.get(link.id);
        return row === undefined ? [] : [[String(feeRows.get(fee.id)), link.table, String(row)]];
      });
    return [[LINK_COLUMNS[kind], 'record', 'record_row'], ...rows];
  }

  /**
   * Links the fees of an imported folder by the rows of a link file.
   * @param kind - commissions or taxes.
   * @param data - the link file, header first.
   * @param ids - what each data row of each imported file was stored as, by the name of its table in the files of all
   *   data.
   * @returns how many links were made, and how many were not: a row that was not stored, a row number of no row,
   * and a table that is not one of the five.
   */
  importLinks(
    kind: FeeKind,
    data: string[][],
    ids: Partial<Record<string, (number | null)[]>>,
  ): { linked: number; failed: number } {
    const [header = [], ...rows] = data;
    const cell = (row: string[], column: string) => (row[header.indexOf(column)] ?? '').trim();
    /**
     * The id a row of a file was stored as; undefined for a number of no row and for a row that was not stored. The
     * files of all data name their tables in camel case: `crypto_investments` is `cryptoInvestments`.
     */
    const stored = (table: FeeKind | FeeRecordTable, text: string) =>
      /^\d+$/.test(text)
        ? (ids[table.replace(/_(\w)/g, (_, letter: string) => letter.toUpperCase())]?.[Number(text) - 1] ?? undefined)
        : undefined;
    let linked = 0;
    for (const row of rows) {
      const table = cell(row, 'record') as FeeRecordTable;
      const feeId = stored(kind, cell(row, LINK_COLUMNS[kind]));
      const id = FEE_RECORD_TABLES.includes(table) ? stored(table, cell(row, 'record_row')) : undefined;
      if (feeId === undefined || id === undefined || !this.takesRecord(kind, feeId)) continue;
      linked += this.services[kind].setRecord([feeId], { table, id });
    }
    return { linked, failed: rows.length - linked };
  }

  /** Two transfers became one: the fees of the dropped one go to the kept one. */
  merged(keptId: number, droppedId: number): void {
    for (const kind of FEE_KINDS) {
      const ids = this.movable(kind, droppedId).map((fee) => fee.id);
      this.services[kind].setRecord(ids, { table: 'transfers', id: keptId });
    }
  }

  /**
   * One transfer became two: each fee goes with the side of its currency when the two sides are in two currencies
   * and the fee is in one of them; otherwise with the side of its date when the two dates differ; otherwise it
   * stays with the sent side.
   */
  split(from: TransferDto, to: TransferDto): void {
    const [sent, received] = [sideOf(from, 'sent'), sideOf(to, 'received')];
    if (!sent || !received) return;
    const withReceived = (fee: FeeRow) => {
      if (sent.currency !== received.currency && fee.original_currency === received.currency) return true;
      if (sent.currency !== received.currency && fee.original_currency === sent.currency) return false;
      return sent.date !== received.date && fee.date === received.date;
    };
    for (const kind of FEE_KINDS) {
      const ids = this.movable(kind, from.id).flatMap((fee) => (withReceived(fee) ? [fee.id] : []));
      this.services[kind].setRecord(ids, { table: 'transfers', id: to.id });
    }
  }

  /**
   * The fees of one kind linked to a transfer that go to another transfer by themselves. A refund linked to the fee
   * it gives back is not one: it goes where its fee goes, with it.
   */
  private movable(kind: FeeKind, transferId: number): FeeRow[] {
    return this.linkedTo(kind, transferId).filter((fee) => fee.refund_of_id == null);
  }

  /** The fees of one kind linked to a transfer. */
  private linkedTo(kind: FeeKind, transferId: number): FeeRow[] {
    return (this.services[kind] as Lister<FeeRow>).list({ transfer_id: [transferId], size: ALL }).items;
  }

  /** Why a record cannot take fees: a table that is not one of the four, or an id of no record. */
  private recordIssues(table: FeeRecordTable, id: number): Issue[] {
    if (!FEE_RECORD_TABLES.includes(table)) return [{ message: INVALID_RECORD(table) }];
    return this.has(table, id) ? [] : [{ message: errorNotFound(id) }];
  }

  /** The not found issue of the first fee that does not exist. */
  private feeIssues(kind: FeeKind, feeIds: number[]): Issue[] {
    const missing = this.missingIssues(kind, feeIds);
    if (missing.length > 0) return missing;
    const following = this.followingIssues(kind, feeIds);
    if (following.length > 0) return following;
    return feeIds.every((feeId) => this.takesRecord(kind, feeId))
      ? []
      : [{ message: errorNotWithheld(kind === 'commissions' ? 'commission' : 'tax') }];
  }

  /** A refund linked to its original is charged on the record of that original, and takes no other. */
  private followingIssues(kind: FeeKind, feeIds: number[]): Issue[] {
    const follows = feeIds.some((feeId) => this.services[kind].get(feeId)?.refund_of_id != null);
    return follows ? [{ message: errorFollows(kind === 'taxes' ? 'tax' : 'commission') }] : [];
  }

  /** The not found issue of the first fee id that no fee has. */
  private missingIssues(kind: FeeKind, feeIds: number[]): Issue[] {
    const missing = feeIds.find((feeId) => this.services[kind].get(feeId) === null);
    return missing === undefined ? [] : [{ message: errorNotFound(missing) }];
  }

  /** Whether a fee is linked to records at all: a commission or a tax that was withheld. */
  private takesRecord(kind: FeeKind, feeId: number): boolean {
    return this.services[kind].get(feeId)?.withheld === true;
  }

  /** A record as a listed fee carries it; null for an id of no record. */
  private record(table: FeeRecordTable, id: number): FeeRecord | null {
    return this.describedOf(table, [id])[0]?.record ?? null;
  }

  /**
   * The records of these ids with what a tax is matched with, in the order of the ids; an id of no record is left
   * out. The labels of the accounts are read once for all of them, and only when a transfer needs them.
   */
  private describedOf(table: FeeRecordTable, ids: number[], whole = false): Described[] {
    let labels: Map<number, string> | undefined;
    const accountLabels = () =>
      (labels ??= new Map(this.services.accounts.choices().map((account) => [account.id, account.label])));
    const described = [...new Set(ids)].flatMap((id) => this.describe(table, id, accountLabels) ?? []);
    if (!whole || !WHOLE_TABLES.includes(table) || described.length === 0) return described;
    const outside = this.outsideOf(
      table,
      described.map(({ record }) => record.id),
    );
    return described.map((one) => ({ ...one, outside: outside.get(one.record.id) ?? [] }));
  }

  /**
   * The External charges linked to records of one table, by the id of the record: what was taken from each before
   * the money reached any account. Read once for all the records.
   */
  private outsideOf(table: FeeRecordTable, ids: number[]): Map<number, Outside[]> {
    const column = FEE_RECORD_COLUMNS[table];
    const found = new Map<number, Outside[]>();
    for (const kind of FEE_KINDS) {
      const rows = (this.services[kind] as Lister<FeeRow & Partial<Record<string, number | null>>>).list({
        [column]: ids,
        account_id: [EXTERNAL],
        size: ALL,
      }).items;
      for (const row of rows) {
        const id = row[column];
        if (typeof id !== 'number' || !takenOutside(row)) continue;
        const charge = { kind, id: row.id, amount: row.original_amount, currency: row.original_currency };
        found.set(id, [...(found.get(id) ?? []), charge]);
      }
    }
    return found;
  }

  /** A record and the amounts a tax is matched with; null for an id of no record. */
  private describe(table: FeeRecordTable, id: number, accountLabels: () => Map<number, string>): Described | null {
    const {
      incomes,
      transfers,
      investments,
      crypto_investments: cryptoInvestments,
      dividends,
      incomeCategories,
      stocks,
      cryptoCurrencies,
    } = this.services;
    const one = (row: { date: string; original_amount: number; original_currency: string }): Part[] => [
      { date: row.date, amount: row.original_amount, currency: row.original_currency },
    ];
    /** A record with one amount: a tax is matched with that amount. */
    const single = (
      label: string,
      row: { date: string; original_amount: number; original_currency: string; description: string | null },
      account: number | null = null,
    ): Described => ({
      record: { table, id, label, parts: one(row), ...described([row.description]) },
      taxed: one(row),
      accounts: account === null ? [] : [account],
    });
    if (table === 'incomes') {
      const row = incomes.get(id);
      return row && single(incomeCategories.get(row.category_id)?.name ?? '', row, row.account_id);
    }
    if (table === 'dividends') {
      const row = dividends.get(id);
      return row && single(stocks.get(row.stock_id)?.ticker ?? '', row, row.account_id);
    }
    if (table === 'investments') {
      const row = investments.get(id);
      if (!row) return null;
      const operation = row.operation === 'buy' ? 'Buy' : 'Sell';
      return single(`${stocks.get(row.stock_id)?.ticker ?? ''} ${operation}`.trim(), row);
    }
    if (table === 'crypto_investments') {
      const row = cryptoInvestments.get(id);
      if (!row) return null;
      const operation = row.operation === 'buy' ? 'Buy' : 'Sell';
      return single(`${cryptoCurrencies.get(row.asset_id)?.code ?? ''} ${operation}`.trim(), row);
    }
    const row = transfers.get(id);
    if (!row) return null;
    const names = [row.from_account_id, row.to_account_id].flatMap((account) =>
      account === null ? [] : [accountLabels().get(account) ?? ''],
    );
    // A tax is taken from money that arrived: from what the transfer received.
    const received = sideOf(row, 'received');
    return {
      record: {
        table,
        id,
        label: names.join(' -> '),
        parts: sidesOf(row),
        ...described([row.sent_description, row.received_description]),
      },
      taxed: received ? [received] : [],
      accounts: [row.from_account_id, row.to_account_id].filter((account): account is number => account !== null),
    };
  }

  /**
   * The hidden fee of a transfer: what the stored rate of the sent date gives for the sent amount, less what
   * arrived and less the External charges linked to the transfer, each at the stored rate of its own date, in the
   * received currency, dated the received date.
   * @param transfer - the transfer.
   * @param charged - the commissions and the taxes linked to the transfer.
   * @param rates - the stored rates; read one by one by default.
   * @returns the item; null for a transfer with one side, a pair or an External charge without a
   * stored rate, and a difference of nothing.
   */
  private hiddenFee(
    transfer: TransferDto,
    charged: FeeItem[],
    rates: RateLookup = this.services.rates.storedRates(false),
  ): FeeItem | null {
    const [sent, received] = [sideOf(transfer, 'sent'), sideOf(transfer, 'received')];
    if (!sent || !received) return null;
    const stored = rates.rate(sent.currency, received.currency, sent.date);
    if (!stored) return null;
    // What an External charge took has a line of its own: it did not vanish.
    let outside = 0;
    for (const item of charged) {
      if (!takenOutside(item)) continue;
      const rate = rates.rate(item.original_currency, received.currency, item.date);
      if (!rate) return null;
      outside += item.original_amount * rate.rate;
    }
    const amount = round2(sent.amount * stored.rate - received.amount - outside);
    if (amount === 0) return null;
    return {
      kind: 'hidden',
      id: null,
      date: received.date,
      original_amount: amount,
      original_currency: received.currency,
      type: null,
      description: null,
      follows: false,
      external: false,
    };
  }

  /**
   * The fees against the amount of a record, each converted by the stored rate of its own date; when every fee is
   * in the currency of the record, nothing is converted.
   * @param items - the fees of the record.
   * @param base - the amount of the record: of an income, an investment, or a dividend, the sent side of a
   * transfer, or its only side.
   * @param currency - the currency to convert into.
   * @param whole - whether the record has a whole amount: its amount plus its External charges.
   * @returns the percentage; null without a currency or a fee, without a rate for a fee or for the record, and for
   * a record of nothing.
   */
  private percent(items: FeeItem[], base: Part, currency: string | undefined, whole: boolean): number | null {
    if (currency === undefined || items.length === 0) return null;
    // Amounts of one currency are compared as they are: rates of different dates would only shift the percent.
    const same = items.every((item) => item.original_currency === base.currency);
    const converted = (part: Part) => {
      if (same) return part.amount;
      const stored = this.services.rates.storedRate(part.currency, currency, part.date);
      return stored ? part.amount * stored.rate : null;
    };
    let amount = converted(base);
    if (amount === null) return null;
    let fees = 0;
    for (const item of items) {
      const fee = converted({ date: item.date, amount: item.original_amount, currency: item.original_currency });
      if (fee === null) return null;
      fees += fee;
      // What was taken before the money reached any account was paid too.
      if (whole && takenOutside(item)) amount += fee;
    }
    return amount === 0 ? null : percentage(fees, amount);
  }
}

/** A commission or a tax as its list gives it, as far as an item needs. */
type FeeRow = {
  id: number;
  date: string;
  original_amount: number;
  original_currency: string;
  type: string;
  description: string | null;
  refund_of_id?: number | null;
  /** The account of the fee; none for the account Unknown. */
  account_id?: number | null;
  /** Whether the fee was taken before the money reached any account. */
  external?: boolean;
};

/** A listed commission or tax as an item. */
function feeItem(kind: 'commission' | 'tax', row: FeeRow): FeeItem {
  return {
    kind,
    id: row.id,
    date: row.date,
    original_amount: row.original_amount,
    original_currency: row.original_currency,
    type: row.type,
    description: row.description,
    follows: row.refund_of_id != null,
    external: row.external === true,
  };
}

/**
 * Whether a fee is small against a record: below a share of an amount of the record in the currency of the fee.
 * @param fee - the amount and the currency of the fee.
 * @param parts - the amounts of the record.
 * @param share - the share, 10% by default.
 */
function isSmall(fee: { amount: number; currency: string }, parts: Part[], share = SMALL_SHARE): boolean {
  return parts.some((part) => part.currency === fee.currency && fee.amount < part.amount * share);
}

/**
 * The description of a record from the descriptions it has: each once, those of the two sides of a transfer
 * joined; nothing for a record without one.
 */
function described(texts: (string | null)[]): { description?: string } {
  const given = [...new Set(texts.filter((text): text is string => Boolean(text)))];
  return given.length > 0 ? { description: given.join(' / ') } : {};
}

/** Whether a fee is an External charge: an amount taken before the money reached any account, not one given back. */
function takenOutside(fee: { external?: boolean; original_amount: number }): boolean {
  return fee.external === true && fee.original_amount > 0;
}

/** An External charge linked to a record: what was taken from it before the money reached any account. */
type Outside = { kind: FeeKind; id: number; amount: number; currency: string };

/** A record with the amounts a tax is matched with: what a transfer received, the amount of any other record. */
type Described = {
  record: FeeRecord;
  taxed: Part[];
  /** The accounts of the record: of either side of a transfer; none for a record without an account. */
  accounts: number[];
  /** The External charges linked to an income or a dividend, when they were asked for. */
  outside?: Outside[];
};

/**
 * The amounts of an income or a dividend as they were before anything was taken outside the accounts: each with the
 * External charges linked to the record in its currency, and with the fee itself when it is one of them and is not
 * linked to the record yet. The amounts of any other record as they are.
 * @param parts - the amounts of the record the fee is matched with.
 * @param described - the record.
 * @param kind - the kind of the fee.
 * @param fee - the fee measured against the record.
 */
function wholeParts(parts: Part[], described: Described, kind: FeeKind, fee: FeeRow): Part[] {
  if (!WHOLE_TABLES.includes(described.record.table)) return parts;
  const linked = (described.outside ?? []).filter((one) => !(one.kind === kind && one.id === fee.id));
  const own = takenOutside(fee) ? [{ amount: fee.original_amount, currency: fee.original_currency }] : [];
  return parts.map((part) => ({
    ...part,
    amount: [...linked, ...own]
      .filter((one) => one.currency === part.currency)
      .reduce((sum, one) => sum + one.amount, part.amount),
  }));
}

/**
 * Whether the accounts let a fee and a record be offered to each other without a search: a fee with an account goes
 * with a record on that account, and with a record without an account.
 */
function sameAccount(feeAccount: number | null | undefined, described: Described): boolean {
  return feeAccount == null || described.accounts.length === 0 || described.accounts.includes(feeAccount);
}

/** The amounts of a record a fee of a kind is matched with: every amount for a commission, `taxed` for a tax. */
function partsFor(kind: FeeKind, described: Described): Part[] {
  return kind === 'taxes' ? described.taxed : described.record.parts;
}

/**
 * Whether a search offers a fee and a record to each other, whatever else the search matched.
 * - The fee is dated no earlier than the record: than what a transfer sent, or its only side.
 * - The fee is in the currency of an amount it is matched with: of either side of a transfer for a commission, of
 *   what was received for a tax.
 * - The amount of a commission is not compared, as a fixed fee can be more than what was moved; a tax is not above
 *   the amount it is taken from, the whole amount of an income or a dividend.
 * @param parts - the amounts of the record the fee is matched with, as `wholeParts` gives them.
 */
function searched(kind: FeeKind, fee: Part, described: Described, parts: Part[]): boolean {
  if (fee.date < described.record.parts[0].date) return false;
  const same = parts.filter((part) => part.currency === fee.currency);
  return kind === 'commissions' ? same.length > 0 : same.some((part) => fee.amount <= part.amount);
}

/** The date, the amount, and the currency of a fee. */
function partOf(row: FeeRow): Part {
  return { date: row.date, amount: row.original_amount, currency: row.original_currency };
}

/** A side of a transfer; null for a side that does not exist. */
function sideOf(transfer: TransferDto, side: 'sent' | 'received'): Part | null {
  const [date, amount, currency] = [transfer[`${side}_date`], transfer[`${side}_amount`], transfer[`${side}_currency`]];
  return date === null || amount === null || currency === null ? null : { date, amount, currency };
}

/** The sides a transfer has, sent first. */
function sidesOf(transfer: TransferDto): Part[] {
  return (['sent', 'received'] as const).flatMap((side) => sideOf(transfer, side) ?? []);
}
