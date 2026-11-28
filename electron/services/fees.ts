import { errorFollows, errorNotFound, percentage } from './core';
import type { Issue, Result } from './core';
import type { AccountService } from './accounts';
import type { CommissionService } from './commissions';
import type { DividendService } from './dividends';
import { FEE_RECORD_COLUMNS, FEE_RECORD_TABLES, linkOf } from './fee-links';
import type { FeeLink, FeeRecord, FeeRecordsSource, FeeRecordTable } from './fee-links';
import type { IncomeCategoryService } from './income-categories';
import type { IncomeService } from './incomes';
import type { InvestmentService } from './investments';
import type { RateService } from './rates';
import type { StockService } from './stocks';
import { ERROR_NOT_WITHHELD } from './taxes';
import type { TaxService } from './taxes';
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
};

/** The fees of a record. */
export type RecordFees = {
  items: FeeItem[];
  /** The fees against the amount of the record, 0-100 and more, in the currency asked for; null when it cannot be worked out. */
  percent: number | null;
};

/** The services of the fees and of the records they are charged on, and those that name a record. */
export type FeeServices = {
  commissions: CommissionService;
  taxes: TaxService;
  incomes: IncomeService;
  transfers: TransferService;
  investments: InvestmentService;
  dividends: DividendService;
  incomeCategories: IncomeCategoryService;
  stocks: StockService;
  accounts: AccountService;
  rates: RateService;
};

/** Page size that lists every row. */
const ALL = Number.MAX_SAFE_INTEGER;

/** What a table is called in messages. */
const INVALID_RECORD = (value: unknown) => `Invalid record: ${String(value)}`;

/** A date, an amount, and a currency: a side of a transfer, or a record with one amount. */
type Part = { date: string; amount: number; currency: string };

const round2 = (value: number) => Math.round(value * 100) / 100;

/** A fee is small against an amount when it is below this share of it: such pairs come first among candidates. */
const SMALL_SHARE = 0.1;

/** A tax is taken from what was received and is below this share of it: only such pairs are candidates. */
const TAX_SHARE = 0.5;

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
  constructor(private readonly services: FeeServices) {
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
    const hidden = transfer ? this.hiddenFee(transfer) : null;
    const items = [
      ...linked('commission', this.services.commissions.list(filter).items),
      ...linked('tax', this.services.taxes.list(filter).items),
      ...(hidden ? [hidden] : []),
    ];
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
    return { ok: true, data: { items, percent: this.percent(items, record.parts[0], currency) } };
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
    const [described] = this.describedOf(table, [id]);
    const { record } = described;
    const parts = partsFor(kind, described);
    const fees = this.services[kind] as Lister<FeeRow>;
    // Only a tax that was withheld is linked to a record. A refund is not offered: it is charged on the record of
    // the fee it gives back, and takes that record with its link to the fee.
    const unlinked = { linked: false, refund: false, ...(kind === 'taxes' && { withheld: 'yes' }) };
    const term = search?.trim();
    const rows = term
      ? fees
          .list({ ...unlinked, search: term, date_from: record.parts[0].date, size: SEARCH_READ })
          .items.filter((row) => searched(kind, partOf(row), described))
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
      isSmall({ amount: row.original_amount, currency: row.original_currency }, parts, SHARES[kind]);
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
    )
      .map((described) => {
        const parts = partsFor(kind, described);
        return { described, parts, small: isSmall(own, parts, SHARES[kind]) };
      })
      .filter(({ described, parts, small }) =>
        term
          ? searched(kind, own, described)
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
   * @param ids - what each data row of each imported file was stored as, by the name of its table.
   * @returns how many links were made, and how many were not: a row that was not stored, a row number of no row,
   * and a table that is not one of the four.
   */
  importLinks(
    kind: FeeKind,
    data: string[][],
    ids: Partial<Record<FeeKind | FeeRecordTable, (number | null)[]>>,
  ): { linked: number; failed: number } {
    const [header = [], ...rows] = data;
    const cell = (row: string[], column: string) => (row[header.indexOf(column)] ?? '').trim();
    /** The id a row of a file was stored as; undefined for a number of no row and for a row that was not stored. */
    const stored = (table: FeeKind | FeeRecordTable, text: string) =>
      /^\d+$/.test(text) ? (ids[table]?.[Number(text) - 1] ?? undefined) : undefined;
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
    return feeIds.every((feeId) => this.takesRecord(kind, feeId)) ? [] : [{ message: ERROR_NOT_WITHHELD }];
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

  /** Whether a fee is linked to records at all: every commission, and a tax that was withheld. */
  private takesRecord(kind: FeeKind, feeId: number): boolean {
    return kind === 'commissions' || this.services.taxes.get(feeId)?.withheld === true;
  }

  /** A record as a listed fee carries it; null for an id of no record. */
  private record(table: FeeRecordTable, id: number): FeeRecord | null {
    return this.describedOf(table, [id])[0]?.record ?? null;
  }

  /**
   * The records of these ids with what a tax is matched with, in the order of the ids; an id of no record is left
   * out. The labels of the accounts are read once for all of them, and only when a transfer needs them.
   */
  private describedOf(table: FeeRecordTable, ids: number[]): Described[] {
    let labels: Map<number, string> | undefined;
    const accountLabels = () =>
      (labels ??= new Map(this.services.accounts.choices().map((account) => [account.id, account.label])));
    return [...new Set(ids)].flatMap((id) => this.describe(table, id, accountLabels) ?? []);
  }

  /** A record and the amounts a tax is matched with; null for an id of no record. */
  private describe(table: FeeRecordTable, id: number, accountLabels: () => Map<number, string>): Described | null {
    const { incomes, transfers, investments, dividends, incomeCategories, stocks } = this.services;
    const one = (row: { date: string; original_amount: number; original_currency: string }): Part[] => [
      { date: row.date, amount: row.original_amount, currency: row.original_currency },
    ];
    /** A record with one amount: a tax is matched with that amount. */
    const single = (label: string, parts: Part[], account: number | null = null): Described => ({
      record: { table, id, label, parts },
      taxed: parts,
      accounts: account === null ? [] : [account],
    });
    if (table === 'incomes') {
      const row = incomes.get(id);
      return row && single(incomeCategories.get(row.category_id)?.name ?? '', one(row), row.account_id);
    }
    if (table === 'dividends') {
      const row = dividends.get(id);
      return row && single(stocks.get(row.stock_id)?.ticker ?? '', one(row), row.account_id);
    }
    if (table === 'investments') {
      const row = investments.get(id);
      if (!row) return null;
      const operation = row.operation === 'buy' ? 'Buy' : 'Sell';
      return single(`${stocks.get(row.stock_id)?.ticker ?? ''} ${operation}`.trim(), one(row));
    }
    const row = transfers.get(id);
    if (!row) return null;
    const names = [row.from_account_id, row.to_account_id].flatMap((account) =>
      account === null ? [] : [accountLabels().get(account) ?? ''],
    );
    // A tax is taken from money that arrived: from what the transfer received.
    const received = sideOf(row, 'received');
    return {
      record: { table, id, label: names.join(' -> '), parts: sidesOf(row) },
      taxed: received ? [received] : [],
      accounts: [row.from_account_id, row.to_account_id].filter((account): account is number => account !== null),
    };
  }

  /**
   * The hidden fee of a transfer: what the stored rate of the sent date gives for the sent amount, less what
   * arrived, in the received currency, dated the received date.
   * @param transfer - the transfer.
   * @returns the item; null for a transfer with one side, a crypto transfer, a pair without a stored rate, and a
   * difference of nothing.
   */
  private hiddenFee(transfer: TransferDto): FeeItem | null {
    const [sent, received] = [sideOf(transfer, 'sent'), sideOf(transfer, 'received')];
    if (!sent || !received || transfer.type === 'crypto') return null;
    const stored = this.services.rates.storedRate(sent.currency, received.currency, sent.date);
    if (!stored) return null;
    const amount = round2(sent.amount * stored.rate - received.amount);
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
    };
  }

  /**
   * The fees against the amount of a record, each converted by the stored rate of its own date.
   * @param items - the fees of the record.
   * @param base - the amount of the record: of an income, an investment, or a dividend, the sent side of a
   * transfer, or its only side.
   * @param currency - the currency to convert into.
   * @returns the percentage; null without a currency or a fee, without a rate for a fee or for the record, and for
   * a record of nothing.
   */
  private percent(items: FeeItem[], base: Part, currency: string | undefined): number | null {
    if (currency === undefined || items.length === 0) return null;
    const converted = (part: Part) => {
      const stored = this.services.rates.storedRate(part.currency, currency, part.date);
      return stored ? part.amount * stored.rate : null;
    };
    const whole = converted(base);
    if (whole === null || whole === 0) return null;
    let fees = 0;
    for (const item of items) {
      const amount = converted({ date: item.date, amount: item.original_amount, currency: item.original_currency });
      if (amount === null) return null;
      fees += amount;
    }
    return percentage(fees, whole);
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

/** A record with the amounts a tax is matched with: what a transfer received, the amount of any other record. */
type Described = {
  record: FeeRecord;
  taxed: Part[];
  /** The accounts of the record: of either side of a transfer; none for a record without an account. */
  accounts: number[];
};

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
 *   the amount it is taken from.
 */
function searched(kind: FeeKind, fee: Part, described: Described): boolean {
  if (fee.date < described.record.parts[0].date) return false;
  const same = partsFor(kind, described).filter((part) => part.currency === fee.currency);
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
