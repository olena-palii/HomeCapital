import { z } from 'zod';
import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { balances, FilterOptions, InstitutionKind, ReadRepository, Repository, SortSpec } from '@db';
import { accountTypes } from '@db';
import { ConvertedService, convertibleFields, descriptionField, EnumField, Field } from './core';
import type { ConvertedColumns, ConvertedInsert, ConvertedRow, FieldsOf, FilterDtoOf, ListSummary } from './core';
import { CASH_INSTITUTION_ID, institutionIdField } from './institutions';
import type { InstitutionService } from './institutions';
import type { CurrencyService } from './currencies';
import type { RateService } from './rates';

export const errorLastFour = 'Last four digits must be 4 digits';

/** The last four digits of an account or a card: optional, exactly 4 digits. Sorts as stored. */
class LastFourField extends Field {
  constructor() {
    const schema = z.string().regex(/^\d{4}$/, errorLastFour);
    const trim = (v: unknown) => (typeof v === 'string' ? v.trim() || undefined : (v ?? undefined));
    super(z.preprocess(trim, schema), z.preprocess(trim, schema.optional()));
  }

  exportFormat(value: unknown): string {
    return typeof value === 'string' ? value : '';
  }
}

const fields = (currencyCodes: readonly string[], institutions: InstitutionService, now: () => Date) =>
  ({
    ...convertibleFields(currencyCodes, now),
    institution_id: institutionIdField('institution_id', institutions)
      .autoCreate()
      .importDefault(CASH_INSTITUTION_ID)
      .default(CASH_INSTITUTION_ID),
    account_type: new EnumField('account_type', accountTypes).nullable(),
    last_four: new LastFourField().nullable(),
    description: descriptionField(),
  }) as const satisfies FieldsOf<BalanceDto>;

type Fields = ReturnType<typeof fields>;

/** Columns `export` accepts, in table order; ids and system columns mean nothing outside this installation. */
const EXPORT_COLUMNS = [
  'date',
  'institution',
  'original_amount',
  'original_currency',
  'amount',
  'currency',
  'account_type',
  'last_four',
  'description',
] as const;

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

export type BalanceDto = InferSelectModel<typeof balances>;
export type BalanceInsert = InferInsertModel<typeof balances>;
export type BalanceField = keyof BalanceDto;
/** The name and kind of the institution of a balance, which rows listed in a default currency carry. */
export type BalanceInstitutionColumns = { institution_name?: string; institution_kind?: InstitutionKind };
export type BalanceListRow = BalanceDto & ConvertedColumns & BalanceInstitutionColumns;

type BalanceList = ConvertedService<BalanceDto, BalanceInsert, Fields>['list'];
/** What `BalanceService.list` takes: filters, sort, pagination, and the currency to convert into. */
export type BalanceListOptions = NonNullable<Parameters<BalanceList>[0]>;
/** What `BalanceService.list` returns: rows with the institution columns when listed in a default currency. */
export type BalanceListResult = ReturnType<BalanceList> & { items: BalanceInstitutionColumns[] };

export class BalanceService extends ConvertedService<BalanceDto, BalanceInsert, Fields> {
  protected fields: Fields;
  /** Fields that make two balances the same when importing. */
  protected duplicateKey = [
    'date',
    'institution_id',
    'original_amount',
    'original_currency',
    'account_type',
    'last_four',
    'description',
  ] as const;
  protected searchColumns: BalanceField[] = ['date', 'original_amount', 'last_four', 'description'];
  protected get batchFields(): string[] {
    return ['date', 'institution_id', 'original_currency', 'account_type', 'description'];
  }
  protected exportColumns(): string[] {
    return [...EXPORT_COLUMNS];
  }
  protected defaultSort: SortSpec<BalanceDto>[] = [
    { column: 'date', order: 'desc' },
    { column: 'id', order: 'desc' },
  ];

  constructor(
    repository: Repository<BalanceDto, BalanceInsert>,
    readRepository: ReadRepository<BalanceListRow>,
    convertedRepository: Repository<ConvertedRow, ConvertedInsert>,
    private readonly institutions: InstitutionService,
    rates: RateService,
    currencies: CurrencyService,
    now?: () => Date,
  ) {
    // The core service reads the table's and the converted columns of the view; its institution columns go to the
    // page as they are, so the view is narrowed here, in one place.
    super(
      repository,
      readRepository as unknown as ReadRepository<BalanceDto & ConvertedColumns>,
      convertedRepository,
      rates,
      currencies,
      now,
    );
    this.fields = fields(
      currencies.list({ size: ALL }).items.map((c) => c.code),
      institutions,
      this.now,
    );
  }

  /**
   * The ids of the institutions of every balance, as text, whatever its year or the list's filters.
   * @param column - `institution_id`.
   * @returns the ids, each once; empty for any other column.
   */
  override options(column: string): string[] {
    if (column !== 'institution_id') return super.options(column);
    return this.repository.distinct(['institution_id']).map((row) => String(row.institution_id));
  }

  /**
   * Search also finds a balance by the name of its institution.
   * @param filter - service filter DTO.
   */
  protected override toRepoFilter(filter: FilterDtoOf<Fields>) {
    const options = super.toRepoFilter(filter);
    if (!options.search) return options;
    const institutionIds = this.institutions.idsMatching(options.search.term);
    if (institutionIds.length === 0) return options;
    return {
      ...options,
      search: { ...options.search, orOneOf: [{ column: 'institution_id' as const, values: institutionIds }] },
    };
  }

  /** Sorting by institution orders balances by the name of the institution. */
  protected override toRepoSort(sortBy?: keyof BalanceDto, sortOrder?: 'asc' | 'desc'): SortSpec<BalanceDto>[] {
    return this.institutions.rankSort(super.toRepoSort(sortBy, sortOrder), 'institution_id', 'name');
  }

  /** Lists balances; with a default currency, each row also has the name and kind of its institution. */
  override list(options: BalanceListOptions = {}): BalanceListResult {
    return super.list(options);
  }

  /**
   * The total of Balances, by account: an institution and an original currency. The period ends on the last day of
   * the date range and starts on January 1 of that year; with no date range it is the latest year of the matching
   * balances. Of every account with a balance in the period, all balances of its latest date in it count.
   * @param filter - repository filter of the list view, with the chosen currency.
   * @returns the sum of the counted amounts, the accounts with an amount that could not be converted, and the number
   * of accounts.
   */
  protected override summary(filter: FilterOptions<BalanceDto & ConvertedColumns>): ListSummary {
    const dateRange = filter.ranges?.find((range) => range.column === 'date');
    const end = (dateRange?.lte ?? dateRange?.gte) as string | undefined;
    const others = (filter.ranges ?? []).filter((range) => range !== dateRange);
    const rows = this.readRepository.export({
      selection: { ...filter, ranges: end ? [...others, { column: 'date', lte: end }] : others },
      sort: [{ column: 'date', order: 'desc' }],
    });
    const start = rows.length > 0 ? `${(end ?? rows[0].date).slice(0, 4)}-01-01` : '';
    const latest = new Map<string, string>();
    const counted = new Map<string, { amount: number; unconverted: boolean }>();
    for (const row of rows) {
      if (row.date < start) break;
      const account = `${row.institution_id}|${row.original_currency}`;
      const date = latest.get(account) ?? row.date;
      if (row.date !== date) continue;
      latest.set(account, date);
      const total = counted.get(account) ?? { amount: 0, unconverted: false };
      counted.set(account, {
        amount: total.amount + (row.amount ?? 0),
        unconverted: total.unconverted || row.amount === null,
      });
    }
    const accounts = [...counted.values()];
    return {
      totalAmount: accounts.reduce((sum, account) => sum + account.amount, 0),
      currency: String(filter.filter?.currency),
      unconverted: accounts.filter((account) => account.unconverted).length,
      count: accounts.length,
    };
  }
}
