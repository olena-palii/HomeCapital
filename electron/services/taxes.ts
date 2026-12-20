import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import { z } from 'zod';
import { taxBases, taxTypes } from '@db';
import type { FilterOptions, ReadRepository, Repository, SortSpec, TaxBase, taxes } from '@db';
import {
  BooleanField,
  CatalogCodeField,
  refundFields,
  transactionIdField,
  descriptionField,
  EnumField,
  errorFollows,
  Field,
  TRANSACTION_DESCRIPTION,
} from './core';
import type {
  ConvertedColumns,
  ConvertedInsert,
  ConvertedRow,
  FieldsOf,
  FilterDtoOf,
  RefundFilter,
  Result,
  UpdateResult,
  AmountRangeFilter,
  TransactionLinkFilter,
} from './core';
import type { CatalogService } from './catalogs';
import { externalAccountField } from './record-accounts';
import type { AccountInstitutionFilter } from './record-accounts';
import type { AccountService } from './accounts';
import type { CurrencyService } from './currencies';
import { FEE_COLUMNS, FeeLinks, feeRecordFields, recordBaseOf, linkValues } from './fee-links';
import type { FeeRecordTable, LinkedFilter } from './fee-links';
import type { RateService } from './rates';
import { WithheldFeeService } from './withheld-fees';

const FIRST_YEAR_OF_RATE_HISTORY = 1999;

export class YearField extends Field {
  declare readonly filterInput: number[];

  constructor(name: string, now: () => Date) {
    const schema = z
      .number({ error: (i) => `Invalid ${name}: ${String(i.input).trim()}. Expected format: YYYY` })
      .int({ error: (i) => `Invalid ${name}: ${String(i.input).trim()}. Expected format: YYYY` })
      .refine((year) => year >= FIRST_YEAR_OF_RATE_HISTORY && year <= now().getFullYear(), {
        error: () => `Year must be from ${FIRST_YEAR_OF_RATE_HISTORY} to ${now().getFullYear()}`,
      });
    const read = (v: unknown): unknown => {
      if (v == null) return undefined;
      if (typeof v !== 'string') return v;
      const text = v.trim();
      return text === '' ? undefined : /^\d+$/.test(text) ? Number(text) : text;
    };
    super(z.preprocess(read, schema), z.preprocess(read, schema.optional()));
  }

  exportFormat(value: unknown): string {
    return typeof value === 'number' ? String(value) : '';
  }
}

abstract class YearByFilter extends Field {
  declare readonly filterInput: 'date' | 'tax_year';
}

const fields = (
  currencyCodes: readonly string[],
  accounts: AccountService,
  countries: CatalogService,
  now: () => Date,
) =>
  ({
    ...refundFields(currencyCodes, now),
    transaction_id: transactionIdField(),
    country: new CatalogCodeField('country', countries.codes()).nullable(),
    type: new EnumField('type', taxTypes).default('unknown'),
    base: new EnumField('base', taxBases).default('unknown'),
    withheld: new BooleanField('withheld').optional(),
    year: new YearField('year', now).nullable(),
    account_id: externalAccountField(accounts),
    external: new BooleanField('external').optional(),
    description: descriptionField(),
    ...feeRecordFields(),
  }) as const satisfies FieldsOf<Omit<TaxDto, 'tax_year'>>;

type Fields = ReturnType<typeof fields> & { institution_id: AccountInstitutionFilter };
type ListOnlyFilters = {
  yearBy: YearByFilter;
  linked: LinkedFilter;
  refund: RefundFilter;
  amount_range: AmountRangeFilter;
  transaction: TransactionLinkFilter;
};

type TaxFields = Fields & ListOnlyFilters;

const EXPORT_COLUMNS = [
  'date',
  'institution',
  'account',
  'account_number',
  'external',
  'original_amount',
  'original_currency',
  'amount',
  'currency',
  'country',
  'type',
  'base',
  'withheld',
  'year',
  'description',
] as const;

const ALL_ROWS = Number.MAX_SAFE_INTEGER;

export type TaxDto = InferSelectModel<typeof taxes>;
export type TaxInsert = InferInsertModel<typeof taxes>;
export type TaxField = keyof TaxDto;
export type TaxListRow = TaxDto & ConvertedColumns;

export class TaxService extends WithheldFeeService<TaxDto, TaxInsert, TaxFields> {
  protected readonly recordsName = 'Taxes';
  protected fields: TaxFields;
  protected override refunds = {
    noun: 'tax',
    name: 'return',
    mirrored: ['type', 'base', 'country', 'year', 'withheld', ...FEE_COLUMNS],
  };
  protected override linkedByOriginal = false;
  protected readonly links = new FeeLinks('tax');
  protected readonly withheldByDefault = false;
  protected duplicateKey = [
    'date',
    'original_amount',
    'original_currency',
    'country',
    'type',
    'year',
    'description',
  ] as const;
  protected optionColumns = ['country'] as const;
  protected searchColumns: TaxField[] = ['date', 'original_amount', 'country', 'description'];
  protected get batchFields(): string[] {
    return [
      'date',
      'account_id',
      'external',
      'year',
      'original_currency',
      'country',
      'type',
      'base',
      'withheld',
      'description',
    ];
  }
  protected exportColumns(): string[] {
    return [...EXPORT_COLUMNS, TRANSACTION_DESCRIPTION];
  }
  protected defaultSort = [
    { column: 'date', order: 'desc' },
    { column: 'transaction_sequence', order: 'desc' },
    { column: 'id', order: 'desc' },
  ] as SortSpec<TaxDto>[];

  constructor(
    repository: Repository<TaxDto, TaxInsert>,
    readRepository: ReadRepository<TaxListRow>,
    convertedRepository: Repository<ConvertedRow, ConvertedInsert>,
    countries: CatalogService,
    protected readonly accounts: AccountService,
    rates: RateService,
    currencies: CurrencyService,
    now?: () => Date,
  ) {
    super(repository, readRepository, convertedRepository, rates, currencies, now);
    this.fields = fields(
      currencies.list({ size: ALL_ROWS }).items.map((c) => c.code),
      accounts,
      countries,
      this.now,
    ) as TaxFields;
  }

  override create(input: Parameters<WithheldFeeService<TaxDto, TaxInsert, TaxFields>['create']>[0]) {
    const base = this.recordBaseUnlessReturn(input);
    if (!base) return super.create(input);
    if (this.namesOtherBase((input as { base?: unknown }).base, base)) return followsRecord();
    return super.create({ ...input, base });
  }

  override update(id: number, patch: Parameters<WithheldFeeService<TaxDto, TaxInsert, TaxFields>['update']>[1]) {
    const stored = this.get(id);
    const parsed = this.parsePatch(patch);
    if (!stored || !parsed.ok) return super.update(id, patch);
    const after = { ...stored, ...parsed.data };
    const amount = typeof after.original_amount === 'number' ? after.original_amount : stored.original_amount;
    const stopsBeingReturn = parsed.data.refund_of_id === undefined && stored.refund_of_id !== null && amount >= 0;
    if (stopsBeingReturn) after.refund_of_id = null;
    const keepsRecord = after.withheld || after.external;
    const base = keepsRecord ? this.recordBaseUnlessReturn(after) : null;
    if (!base) return super.update(id, patch);
    if (this.namesOtherBase(parsed.data.base, base)) return followsRecord();
    return super.update(id, { ...patch, base });
  }

  override batchUpdate(
    selection: Parameters<WithheldFeeService<TaxDto, TaxInsert, TaxFields>['batchUpdate']>[0],
    patch: Parameters<WithheldFeeService<TaxDto, TaxInsert, TaxFields>['batchUpdate']>[1],
  ): Result<UpdateResult> {
    if (patch.base === undefined) return super.batchUpdate(selection, patch);
    const parsed = this.parsePatch(patch);
    if (!parsed.ok) return super.batchUpdate(selection, patch);
    const rows = this.repository.export({ selection: this.toRepoSelection(selection), sort: [] });
    const keepsRecordBase = (row: TaxDto) => {
      const afterUpdate = { ...row, ...parsed.data };
      return (afterUpdate.withheld || afterUpdate.external) && this.recordBaseUnlessReturn(row) !== null;
    };
    const linked = rows.filter(keepsRecordBase).map((row) => row.id);
    if (linked.length === 0) return super.batchUpdate(selection, patch);
    const free = rows.filter((row) => !keepsRecordBase(row)).map((row) => row.id);
    const rest = { ...patch, base: undefined };
    const none: Result<UpdateResult> = { ok: true, data: { updated: 0 } };
    const first = super.batchUpdate(free, patch);
    if (!first.ok) return first;
    const second = Object.values(rest).some((value) => value !== undefined) ? super.batchUpdate(linked, rest) : none;
    if (!second.ok) return second;
    const sum = (key: keyof UpdateResult) => (first.data[key] ?? 0) + (second.data[key] ?? 0);
    return {
      ok: true,
      data: {
        updated: sum('updated'),
        ...(sum('following') > 0 && { following: sum('following') }),
        fromRecord: linked.length,
        ...(sum('otherCurrency') > 0 && { otherCurrency: sum('otherCurrency') }),
        ...(sum('locked') > 0 && { locked: sum('locked') }),
      },
    };
  }

  private recordBaseUnlessReturn(values: Record<string, unknown>): TaxBase | null {
    return typeof values.refund_of_id === 'number' ? null : recordBaseOf(values);
  }

  private namesOtherBase(sent: unknown, base: TaxBase): boolean {
    if (sent == null || (typeof sent === 'string' && sent.trim() === '')) return false;
    return this.matchKey('base', sent) !== this.matchKey('base', base);
  }

  protected override linkWrite(link: { table: FeeRecordTable; id: number } | null): Record<string, unknown> {
    const values = super.linkWrite(link);
    const base = recordBaseOf(linkValues(link));
    return base ? { ...values, base } : values;
  }

  protected override toRepoFilter(filter: FilterDtoOf<TaxFields>): FilterOptions<TaxDto> {
    const repo = super.toRepoFilter(filter);
    const years = filter.yearBy === 'tax_year' ? wholeYears(filter) : undefined;
    if (!years) return repo;
    const ranges = [
      ...(repo.ranges?.filter((range) => range.column !== 'date') ?? []),
      { column: 'tax_year' as const, ...years },
    ];
    return { ...repo, ranges };
  }
}

const followsRecord = () => ({ ok: false as const, issues: [{ field: 'base', message: errorFollows('record') }] });

function wholeYears(filter: { date_from?: string; date_to?: string }): { gte?: number; lte?: number } | undefined {
  const { date_from: from, date_to: to } = filter;
  if (!from && !to) return undefined;
  if ((from && !from.endsWith('-01-01')) || (to && !to.endsWith('-12-31'))) return undefined;
  return { gte: from ? Number(from.slice(0, 4)) : undefined, lte: to ? Number(to.slice(0, 4)) : undefined };
}
