import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import { commissionTypes } from '@db';
import type { commissions, ReadRepository, Repository, SortSpec } from '@db';
import { ConvertedService, convertibleFields, descriptionField, EnumField } from './core';
import type { ConvertedColumns, ConvertedInsert, ConvertedRow, FieldsOf } from './core';
import type { CurrencyService } from './currencies';
import type { RateService } from './rates';

const fields = (currencyCodes: readonly string[], now: () => Date) =>
  ({
    ...convertibleFields(currencyCodes, now),
    type: new EnumField('type', commissionTypes).default('other'),
    description: descriptionField(),
  }) as const satisfies FieldsOf<CommissionDto>;

type Fields = ReturnType<typeof fields>;

/** Columns `export` accepts; ids and system columns mean nothing outside this installation. */
const EXPORT_COLUMNS = [
  'date',
  'original_amount',
  'original_currency',
  'amount',
  'currency',
  'type',
  'description',
] as const;

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

export type CommissionDto = InferSelectModel<typeof commissions>;
export type CommissionInsert = InferInsertModel<typeof commissions>;
export type CommissionField = keyof CommissionDto;
export type CommissionListRow = CommissionDto & ConvertedColumns;

export class CommissionService extends ConvertedService<CommissionDto, CommissionInsert, Fields> {
  protected fields: Fields;
  /** Fields that make two commissions the same charge when importing. */
  protected duplicateKey = ['date', 'original_amount', 'original_currency', 'type', 'description'] as const;
  protected searchColumns: CommissionField[] = ['date', 'original_amount', 'description'];
  protected get batchFields(): string[] {
    return ['date', 'original_currency', 'type', 'description'];
  }
  protected exportColumns(): string[] {
    return [...EXPORT_COLUMNS];
  }
  protected defaultSort: SortSpec<CommissionDto>[] = [
    { column: 'date', order: 'desc' },
    { column: 'id', order: 'desc' },
  ];

  constructor(
    repository: Repository<CommissionDto, CommissionInsert>,
    readRepository: ReadRepository<CommissionListRow>,
    convertedRepository: Repository<ConvertedRow, ConvertedInsert>,
    rates: RateService,
    currencies: CurrencyService,
    now?: () => Date,
  ) {
    super(repository, readRepository, convertedRepository, rates, currencies, now);
    this.fields = fields(
      currencies.list({ size: ALL }).items.map((c) => c.code),
      this.now,
    );
  }
}
