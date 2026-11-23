import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { dividends, ReadRepository, Repository, SortSpec } from '@db';
import { ConvertedService, convertibleFields, descriptionField, TickerField } from './core';
import type {
  ConvertedColumns,
  ConvertedInsert,
  ConvertedRow,
  CreateInputOf,
  FieldsOf,
  FilterDtoOf,
  Issue,
  Result,
  TableSelection,
  UpdateResult,
} from './core';
import { errorInstitutionKind, INSTITUTION_LABEL, institutionIdField } from './institutions';
import type { InstitutionService } from './institutions';
import type { CurrencyService } from './currencies';
import type { RateService } from './rates';

const fields = (currencyCodes: readonly string[], institutions: InstitutionService, now: () => Date) =>
  ({
    ...convertibleFields(currencyCodes, now),
    broker_id: institutionIdField('broker_id', institutions),
    stock: new TickerField('stock'),
    description: descriptionField(),
  }) as const satisfies FieldsOf<DividendDto>;

type Fields = ReturnType<typeof fields>;

/** Columns `export` accepts, in table order; ids and system columns mean nothing outside this installation. */
const EXPORT_COLUMNS = [
  'date',
  'broker',
  'stock',
  'original_amount',
  'original_currency',
  'amount',
  'currency',
  'description',
] as const;

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

export type DividendDto = InferSelectModel<typeof dividends>;
export type DividendInsert = InferInsertModel<typeof dividends>;
export type DividendField = keyof DividendDto;
export type DividendListRow = DividendDto & ConvertedColumns;

export class DividendService extends ConvertedService<DividendDto, DividendInsert, Fields> {
  protected fields: Fields;
  /** Fields that make two dividends the same payment when importing. */
  protected duplicateKey = [
    'date',
    'broker_id',
    'stock',
    'original_amount',
    'original_currency',
    'description',
  ] as const;
  protected optionColumns = ['stock'] as const;
  protected searchColumns: DividendField[] = ['date', 'original_amount', 'stock', 'description'];
  protected get batchFields(): string[] {
    return ['date', 'broker_id', 'stock', 'original_currency', 'description'];
  }
  protected exportColumns(): string[] {
    return [...EXPORT_COLUMNS];
  }
  protected defaultSort: SortSpec<DividendDto>[] = [
    { column: 'date', order: 'desc' },
    { column: 'id', order: 'desc' },
  ];

  constructor(
    repository: Repository<DividendDto, DividendInsert>,
    readRepository: ReadRepository<DividendListRow>,
    convertedRepository: Repository<ConvertedRow, ConvertedInsert>,
    private readonly institutions: InstitutionService,
    rates: RateService,
    currencies: CurrencyService,
    now?: () => Date,
  ) {
    super(repository, readRepository, convertedRepository, rates, currencies, now);
    this.fields = fields(
      currencies.list({ size: ALL }).items.map((c) => c.code),
      institutions,
      this.now,
    );
  }

  /** A dividend is paid through a broker. */
  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    return [...super.rowIssues(row), ...this.brokerIssues(row.broker_id)];
  }

  /** A dividend is paid through a broker. */
  override batchUpdate(
    selection: TableSelection<FilterDtoOf<Fields>, DividendDto>,
    patch: Partial<CreateInputOf<Fields>>,
  ): Result<UpdateResult> {
    const issues = this.brokerIssues(patch.broker_id);
    if (issues.length > 0) return { ok: false, issues };
    return super.batchUpdate(selection, patch);
  }

  /**
   * Checks that the broker of a dividend is an institution of kind broker.
   * @param broker - the id, or in import the code or name; an institution that does not exist is reported elsewhere.
   * @returns the issue when the institution is of another kind.
   */
  private brokerIssues(broker: unknown): Issue[] {
    const institution = this.institutions.find(broker);
    if (!institution || institution.kind === 'broker') return [];
    return [{ field: 'broker_id', message: errorInstitutionKind('Broker', 'broker') }];
  }

  /**
   * Distinct values of an option column over every dividend; for `broker_id`, the ids of the brokers the dividends
   * were paid through, as text.
   * @param column - `stock` or `broker_id`.
   * @returns the values, each once; empty for any other column.
   */
  override options(column: string): string[] {
    if (column !== 'broker_id') return super.options(column);
    return this.repository.distinct(['broker_id']).map((row) => String(row.broker_id));
  }

  /** Sorting by broker orders dividends by the code of the broker, or its name when it has no code. */
  protected override toRepoSort(sortBy?: keyof DividendDto, sortOrder?: 'asc' | 'desc'): SortSpec<DividendDto>[] {
    return this.institutions.rankSort(super.toRepoSort(sortBy, sortOrder), 'broker_id', INSTITUTION_LABEL);
  }

  /**
   * Whether any dividend was paid through a broker.
   * @param brokerId - id of the institution.
   */
  hasBroker(brokerId: number): boolean {
    return this.repository.find({ broker_id: brokerId }).length > 0;
  }
}
