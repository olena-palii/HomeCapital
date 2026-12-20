import type { ReadRepository } from '@db';
import { errorFollows, errorNotFound, percentage } from './core';
import type { DateRange, Issue, RateLookup, Result, UnconvertedSummary } from './core';
import type { AccountService } from './accounts';
import type { CommissionListRow, CommissionService } from './commissions';
import type { DividendService } from './dividends';
import { errorNotWithheld, FEE_RECORD_COLUMNS, FEE_RECORD_TABLES } from './fee-links';
import type { FeeRecord, FeeRecordsSource, FeeRecordTable } from './fee-links';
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

export type FeeKind = 'commissions' | 'taxes';
const FEE_KINDS: FeeKind[] = ['commissions', 'taxes'];

export type FeeItem = {
  kind: 'commission' | 'tax' | 'hidden';
  id: number | null;
  date: string;
  original_amount: number;
  original_currency: string;
  type: string | null;
  description: string | null;
  follows: boolean;
  external: boolean;
};

export type RecordFees = {
  items: FeeItem[];
  percent: number | null;
};

export type ExternalAdjustments = { adjustments: Map<number, number>; unconverted: UnconvertedSummary };

export type LinkedTaxes = { taxes: Map<number, number>; unconverted: UnconvertedSummary };

export type LinkedCharges = {
  adjustments: Map<number, number>;
  taxes: Map<number, number>;
  unconverted: UnconvertedSummary;
  unconverted_by: Map<number, string[]>;
};

export type TransferHiddenFee = {
  transfer_id: number;
  date: string;
  institution_id: number;
  account_id: number;
  amount: number;
  original_amount: number;
  original_currency: string;
};

export type TransferHiddenFees = { items: TransferHiddenFee[]; total: number; unconverted: UnconvertedSummary };

export type InvestmentFee = {
  kind: 'commission' | 'tax';
  id: number;
  date: string;
  amount: number;
  original_amount: number;
  original_currency: string;
  converted: boolean;
  investment_id: number | null;
  dividend_id: number | null;
  institution_id: number | null;
  account_id: number | null;
  external: boolean;
};

export type InvestmentFees = { items: InvestmentFee[]; unconverted: UnconvertedSummary };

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

export type FeeViews = {
  commissions: ReadRepository<CommissionListRow>;
  taxes: ReadRepository<TaxListRow>;
};

type ViewFeeRow = Pick<
  TaxListRow,
  'id' | 'date' | 'original_amount' | 'original_currency' | 'external' | 'currency' | 'amount'
> & { income_id: number | null; dividend_id: number | null };

type TransferFeeRow = Pick<
  TaxListRow,
  'id' | 'date' | 'original_amount' | 'original_currency' | 'type' | 'description' | 'refund_of_id' | 'external'
> & { currency: string; transfer_id: number | null };

const ALL_ROWS = Number.MAX_SAFE_INTEGER;

const errorInvalidRecord = (value: unknown) => `Invalid record: ${String(value)}`;

type Part = { date: string; amount: number; currency: string };

const round2 = (value: number) => Math.round(value * 100) / 100;

const MIN_HIDDEN_LOSS = 0.01;

const SQLITE_SAFE_IDS_PER_READ = 500;

function chunked(ids: number[]): number[][] {
  const parts: number[][] = [];
  for (let i = 0; i < ids.length; i += SQLITE_SAFE_IDS_PER_READ) parts.push(ids.slice(i, i + SQLITE_SAFE_IDS_PER_READ));
  return parts;
}

const ONE_READ_FASTER_ABOVE_RECORDS = 4000;

const ONE_READ_FASTER_ABOVE_TRANSFERS = 1500;

const SMALL_SHARE = 0.1;

const TAX_SHARE = 0.5;

const WHOLE_AMOUNT_TABLES: readonly FeeRecordTable[] = ['incomes', 'dividends'];

const SMALL_SHARE_OF: Record<FeeKind, number> = { commissions: SMALL_SHARE, taxes: TAX_SHARE };

const MAX_ROWS_READ_BY_SEARCH = 1000;

const MAX_SEARCH_RESULTS = 100;

type Lister<TRow> = { list(options: object): { items: TRow[] } };

export class FeeService implements FeeRecordsSource, TransferFeesSource {
  constructor(
    private readonly services: FeeServices,
    private readonly views: FeeViews,
  ) {
    services.commissions.setRecordsSource(this);
    services.taxes.setRecordsSource(this);
    services.transfers.setFeesSource(this);
  }

  has(table: FeeRecordTable, id: number): boolean {
    return this.services[table].get(id) !== null;
  }

  recordsOf(table: FeeRecordTable, ids: number[]): Map<number, FeeRecord> {
    return new Map(this.describedOf(table, ids).map(({ record }) => [record.id, record]));
  }

  of(table: FeeRecordTable, id: number, currency?: string): Result<RecordFees> {
    const issues = this.recordIssues(table, id);
    if (issues.length > 0) return { ok: false, issues };
    const record = this.record(table, id) as FeeRecord;
    const transfer = table === 'transfers' ? this.services.transfers.get(id) : null;
    const filter = { [FEE_RECORD_COLUMNS[table]]: [id], size: ALL_ROWS };
    const linked = (kind: 'commission' | 'tax', rows: FeeRow[]): FeeItem[] => rows.map((row) => feeItem(kind, row));
    const charged = [
      ...linked('commission', this.services.commissions.list(filter).items),
      ...linked('tax', this.services.taxes.list(filter).items),
    ];
    const hidden = transfer ? this.hiddenFee(transfer, charged) : null;
    const items = [...charged, ...(hidden ? [hidden] : [])];
    const [sent, received] = transfer ? [transfer.sent_currency, transfer.received_currency] : [null, null];
    const kinds = ['commission', 'tax', 'hidden'];
    items.sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        feeRankOnDate(a, sent, received) - feeRankOnDate(b, sent, received) ||
        kinds.indexOf(a.kind) - kinds.indexOf(b.kind) ||
        (a.id ?? 0) - (b.id ?? 0),
    );
    return {
      ok: true,
      data: { items, percent: this.percent(items, record.parts[0], currency, WHOLE_AMOUNT_TABLES.includes(table)) },
    };
  }

  externalAdjustments(table: 'incomes' | 'dividends', recordIds: number[], currency: string): ExternalAdjustments {
    const { adjustments, unconverted } = this.linkedCharges(table, recordIds, currency, 'external');
    return { adjustments, unconverted };
  }

  linkedTaxes(table: 'incomes' | 'dividends', recordIds: number[], currency: string): LinkedTaxes {
    const { taxes, unconverted } = this.linkedCharges(table, recordIds, currency, 'taxes');
    return { taxes, unconverted };
  }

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
    const kinds: FeeKind[] = only === 'taxes' ? ['taxes'] : FEE_KINDS;
    for (const kind of kinds) {
      const externalOnly = kind === 'commissions' || only === 'external';
      const view = this.views[kind] as unknown as ReadRepository<ViewFeeRow>;
      const filter = { currency, ...(externalOnly ? { external: true } : {}) };
      const groupBy = [column, 'external', 'original_currency', 'original_amount'] as const;
      const asked = new Set(recordIds);
      const groups =
        recordIds.length > ONE_READ_FASTER_ABOVE_RECORDS
          ? view
              .sum({ filter, notNull: [column], column: 'amount', groupBy })
              .filter((group) => asked.has(group[column] as number))
          : chunked(recordIds).flatMap((ids) =>
              view.sum({ filter, oneOf: [{ column, values: ids }], column: 'amount', groupBy }),
            );
      for (const group of groups) {
        const id = group[column];
        if (typeof id !== 'number') continue;
        const externalCharge = only !== 'taxes' && isExternalCharge(group);
        const linkedTax = kind === 'taxes' && only !== 'external';
        if (!externalCharge && !linkedTax) continue;
        const feesWithoutRate = group.count - group.filled;
        for (let n = 0; n < feesWithoutRate; n += 1) {
          count += 1;
          missing.add(group.original_currency);
          const currencies = unconverted_by.get(id) ?? [];
          currencies.push(group.original_currency);
          unconverted_by.set(id, currencies);
        }
        if (externalCharge) add(adjustments, id, group.sum ?? 0);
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

  transferHiddenFees(period: DateRange, currency: string): TransferHiddenFees {
    const { transfers, accounts, rates } = this.services;
    const listed = transfers
      .list({ date_from: period.from, date_to: period.to, sides: 'both', size: ALL_ROWS })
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
    if (ids.length > ONE_READ_FASTER_ABOVE_TRANSFERS) {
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
      if (!hidden || hidden.original_amount < MIN_HIDDEN_LOSS || transfer.to_account_id === null) continue;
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

  candidates(kind: FeeKind, table: FeeRecordTable, id: number, search?: string): Result<FeeItem[]> {
    const issues = this.recordIssues(table, id);
    if (issues.length > 0) return { ok: false, issues };
    const [described] = this.describedOf(table, [id], true);
    const { record } = described;
    const parts = partsFor(kind, described);
    const fees = this.services[kind] as Lister<FeeRow>;
    const unlinked = { linked: false, refund: false, withheld: 'yes' };
    const term = search?.trim();
    const rows = term
      ? fees
          .list({ ...unlinked, search: term, date_from: record.parts[0].date, size: MAX_ROWS_READ_BY_SEARCH })
          .items.filter((row) => searched(kind, partOf(row), described, wholeParts(parts, described, kind, row)))
      : parts
          .flatMap(
            (part) =>
              fees.list({
                ...unlinked,
                date_from: part.date,
                date_to: part.date,
                original_currency: [part.currency],
                size: ALL_ROWS,
              }).items,
          )
          .filter((row) => accountsAllowPair(row.account_id, described));
    const small = (row: FeeRow) =>
      isSmall(
        { amount: row.original_amount, currency: row.original_currency },
        wholeParts(parts, described, kind, row),
        SMALL_SHARE_OF[kind],
      );
    const offered = (row: FeeRow) => kind !== 'taxes' || Boolean(term) || small(row);
    const unique = [...new Map(rows.map((row) => [row.id, row])).values()].filter(offered);
    unique.sort((a, b) => Number(small(b)) - Number(small(a)) || b.date.localeCompare(a.date) || b.id - a.id);
    const kept = term ? unique.slice(0, MAX_SEARCH_RESULTS) : unique;
    return { ok: true, data: kept.map((row) => feeItem(kind === 'commissions' ? 'commission' : 'tax', row)) };
  }

  records(kind: FeeKind, feeId: number, table: FeeRecordTable, search?: string): Result<FeeRecord[]> {
    const fee = this.services[kind].get(feeId);
    if (!fee) return { ok: false, issues: [{ message: errorNotFound(feeId) }] };
    if (!FEE_RECORD_TABLES.includes(table)) return { ok: false, issues: [{ message: errorInvalidRecord(table) }] };
    if (!this.takesRecord(kind, feeId)) return { ok: true, data: [] };
    const own = { date: fee.date, amount: fee.original_amount, currency: fee.original_currency };
    const term = search?.trim();
    const dated = { date_from: own.date, date_to: own.date };
    const options = term
      ? { search: term, size: MAX_ROWS_READ_BY_SEARCH }
      : table === 'transfers'
        ? { ...dated, currencies: [own.currency], size: ALL_ROWS }
        : { ...dated, original_currency: [own.currency], size: ALL_ROWS };
    const listed = (this.services[table] as Lister<{ id: number }>).list(options).items;
    const matches = (part: Part) => part.date === own.date && part.currency === own.currency;
    const found = this.describedOf(
      table,
      listed.map((row) => row.id),
      true,
    )
      .map((described) => {
        const parts = partsFor(kind, described);
        const whole = wholeParts(parts, described, kind, fee);
        return { described, parts, whole, small: isSmall(own, whole, SMALL_SHARE_OF[kind]) };
      })
      .filter(({ described, parts, whole, small }) =>
        term
          ? searched(kind, own, described, whole)
          : parts.some(matches) && (kind !== 'taxes' || small) && accountsAllowPair(fee.account_id, described),
      )
      .sort(
        (a, b) =>
          Number(b.small) - Number(a.small) ||
          b.described.record.parts[0].date.localeCompare(a.described.record.parts[0].date) ||
          b.described.record.id - a.described.record.id,
      )
      .map(({ described }) => described.record);
    return { ok: true, data: term ? found.slice(0, MAX_SEARCH_RESULTS) : found };
  }

  chargedOn(table: FeeRecordTable, ids: number[]): { kind: FeeKind; id: number; of: number; transaction_id: number }[] {
    if (ids.length === 0) return [];
    const column = FEE_RECORD_COLUMNS[table];
    return FEE_KINDS.flatMap((kind) =>
      (this.services[kind] as Lister<FeeRow & { [K in typeof column]?: number | null }>)
        .list({ [column]: ids, transaction: true, size: ALL_ROWS })
        .items.flatMap((row) => {
          const [of, transaction_id] = [row[column], row.transaction_id];
          return of == null || transaction_id == null ? [] : [{ kind, id: row.id, of, transaction_id }];
        }),
    );
  }

  link(kind: FeeKind, feeIds: number[], table: FeeRecordTable, id: number): Result<number> {
    const issues = [...this.recordIssues(table, id), ...this.linkIssues(kind, feeIds)];
    if (issues.length > 0) return { ok: false, issues };
    return { ok: true, data: this.services[kind].setRecord(feeIds, { table, id }) };
  }

  unlink(kind: FeeKind, feeIds: number[]): Result<number> {
    const missing = this.missingIssues(kind, feeIds);
    const issues = missing.length > 0 ? missing : this.followingIssues(kind, feeIds);
    if (issues.length > 0) return { ok: false, issues };
    return { ok: true, data: this.services[kind].setRecord(feeIds, null) };
  }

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

  merged(keptId: number, droppedId: number): void {
    for (const kind of FEE_KINDS) {
      const ids = this.movable(kind, droppedId).map((fee) => fee.id);
      this.services[kind].setRecord(ids, { table: 'transfers', id: keptId });
    }
  }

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

  private movable(kind: FeeKind, transferId: number): FeeRow[] {
    return this.linkedTo(kind, transferId).filter((fee) => fee.refund_of_id == null);
  }

  private linkedTo(kind: FeeKind, transferId: number): FeeRow[] {
    return (this.services[kind] as Lister<FeeRow>).list({ transfer_id: [transferId], size: ALL_ROWS }).items;
  }

  private recordIssues(table: FeeRecordTable, id: number): Issue[] {
    if (!FEE_RECORD_TABLES.includes(table)) return [{ message: errorInvalidRecord(table) }];
    return this.has(table, id) ? [] : [{ message: errorNotFound(id) }];
  }

  private linkIssues(kind: FeeKind, feeIds: number[]): Issue[] {
    const missing = this.missingIssues(kind, feeIds);
    if (missing.length > 0) return missing;
    const following = this.followingIssues(kind, feeIds);
    if (following.length > 0) return following;
    return feeIds.every((feeId) => this.takesRecord(kind, feeId))
      ? []
      : [{ message: errorNotWithheld(kind === 'commissions' ? 'commission' : 'tax') }];
  }

  private followingIssues(kind: FeeKind, feeIds: number[]): Issue[] {
    const follows = feeIds.some((feeId) => this.services[kind].get(feeId)?.refund_of_id != null);
    return follows ? [{ message: errorFollows(kind === 'taxes' ? 'tax' : 'commission') }] : [];
  }

  private missingIssues(kind: FeeKind, feeIds: number[]): Issue[] {
    const missing = feeIds.find((feeId) => this.services[kind].get(feeId) === null);
    return missing === undefined ? [] : [{ message: errorNotFound(missing) }];
  }

  private takesRecord(kind: FeeKind, feeId: number): boolean {
    return this.services[kind].get(feeId)?.withheld === true;
  }

  private record(table: FeeRecordTable, id: number): FeeRecord | null {
    return this.describedOf(table, [id])[0]?.record ?? null;
  }

  private describedOf(table: FeeRecordTable, ids: number[], withExternalCharges = false): Described[] {
    let labels: Map<number, string> | undefined;
    const accountLabels = () =>
      (labels ??= new Map(this.services.accounts.choices().map((account) => [account.id, account.label])));
    const described = [...new Set(ids)].flatMap((id) => this.describe(table, id, accountLabels) ?? []);
    if (!withExternalCharges || !WHOLE_AMOUNT_TABLES.includes(table) || described.length === 0) return described;
    const outside = this.externalChargesOf(
      table,
      described.map(({ record }) => record.id),
    );
    return described.map((one) => ({ ...one, outside: outside.get(one.record.id) ?? [] }));
  }

  private externalChargesOf(table: FeeRecordTable, ids: number[]): Map<number, Outside[]> {
    const column = FEE_RECORD_COLUMNS[table];
    const found = new Map<number, Outside[]>();
    for (const kind of FEE_KINDS) {
      const rows = (this.services[kind] as Lister<FeeRow & Partial<Record<string, number | null>>>).list({
        [column]: ids,
        account_id: [EXTERNAL],
        size: ALL_ROWS,
      }).items;
      for (const row of rows) {
        const id = row[column];
        if (typeof id !== 'number' || !isExternalCharge(row)) continue;
        const charge = { kind, id: row.id, amount: row.original_amount, currency: row.original_currency };
        found.set(id, [...(found.get(id) ?? []), charge]);
      }
    }
    return found;
  }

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

  private hiddenFee(
    transfer: TransferDto,
    charged: FeeItem[],
    rates: RateLookup = this.services.rates.storedRates(false),
  ): FeeItem | null {
    const [sent, received] = [sideOf(transfer, 'sent'), sideOf(transfer, 'received')];
    if (!sent || !received) return null;
    const stored = rates.rate(sent.currency, received.currency, sent.date);
    if (!stored) return null;
    let externalCharges = 0;
    for (const item of charged) {
      if (!isExternalCharge(item)) continue;
      const rate = rates.rate(item.original_currency, received.currency, item.date);
      if (!rate) return null;
      externalCharges += item.original_amount * rate.rate;
    }
    const amount = round2(sent.amount * stored.rate - received.amount - externalCharges);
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

  private percent(items: FeeItem[], base: Part, currency: string | undefined, hasWholeAmount: boolean): number | null {
    if (currency === undefined || items.length === 0) return null;
    const allInRecordCurrency = items.every((item) => item.original_currency === base.currency);
    const converted = (part: Part) => {
      if (allInRecordCurrency) return part.amount;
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
      if (hasWholeAmount && isExternalCharge(item)) amount += fee;
    }
    return amount === 0 ? null : percentage(fees, amount);
  }
}

type FeeRow = {
  id: number;
  date: string;
  original_amount: number;
  original_currency: string;
  type: string;
  description: string | null;
  refund_of_id?: number | null;
  account_id?: number | null;
  external?: boolean;
  transaction_id?: number | null;
};

function feeRankOnDate(item: FeeItem, sentCurrency: string | null, receivedCurrency: string | null): number {
  if (item.kind === 'hidden') return 1;
  if (item.original_currency === sentCurrency) return 0;
  return item.original_currency === receivedCurrency ? 2 : 3;
}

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

function isSmall(fee: { amount: number; currency: string }, parts: Part[], share = SMALL_SHARE): boolean {
  return parts.some((part) => part.currency === fee.currency && fee.amount < part.amount * share);
}

function described(texts: (string | null)[]): { description?: string } {
  const given = [...new Set(texts.filter((text): text is string => Boolean(text)))];
  return given.length > 0 ? { description: given.join(' / ') } : {};
}

function isExternalCharge(fee: { external?: boolean; original_amount: number }): boolean {
  return fee.external === true && fee.original_amount > 0;
}

type Outside = { kind: FeeKind; id: number; amount: number; currency: string };

type Described = {
  record: FeeRecord;
  taxed: Part[];
  accounts: number[];
  outside?: Outside[];
};

function wholeParts(parts: Part[], described: Described, kind: FeeKind, fee: FeeRow): Part[] {
  if (!WHOLE_AMOUNT_TABLES.includes(described.record.table)) return parts;
  const linked = (described.outside ?? []).filter((one) => !(one.kind === kind && one.id === fee.id));
  const own = isExternalCharge(fee) ? [{ amount: fee.original_amount, currency: fee.original_currency }] : [];
  return parts.map((part) => ({
    ...part,
    amount: [...linked, ...own]
      .filter((one) => one.currency === part.currency)
      .reduce((sum, one) => sum + one.amount, part.amount),
  }));
}

function accountsAllowPair(feeAccount: number | null | undefined, described: Described): boolean {
  return feeAccount == null || described.accounts.length === 0 || described.accounts.includes(feeAccount);
}

function partsFor(kind: FeeKind, described: Described): Part[] {
  return kind === 'taxes' ? described.taxed : described.record.parts;
}

function searched(kind: FeeKind, fee: Part, described: Described, parts: Part[]): boolean {
  if (fee.date < described.record.parts[0].date) return false;
  const same = parts.filter((part) => part.currency === fee.currency);
  return kind === 'commissions' ? same.length > 0 : same.some((part) => fee.amount <= part.amount);
}

function partOf(row: FeeRow): Part {
  return { date: row.date, amount: row.original_amount, currency: row.original_currency };
}

function sideOf(transfer: TransferDto, side: 'sent' | 'received'): Part | null {
  const [date, amount, currency] = [transfer[`${side}_date`], transfer[`${side}_amount`], transfer[`${side}_currency`]];
  return date === null || amount === null || currency === null ? null : { date, amount, currency };
}

function sidesOf(transfer: TransferDto): Part[] {
  return (['sent', 'received'] as const).flatMap((side) => sideOf(transfer, side) ?? []);
}
