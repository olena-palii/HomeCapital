import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { balances, FilterOptions, ReadRepository, Repository, SortSpec } from '@db';
import { BooleanField, ConvertedService, convertibleFields, descriptionField, StringField } from './core';
import type { ConvertedColumns, ConvertedInsert, ConvertedRow, FieldsOf, ListSummary } from './core';
import type { CurrencyService } from './currencies';
import type { RateService } from './rates';

const fields = (currencyCodes: readonly string[], now: () => Date) =>
  ({
    ...convertibleFields(currencyCodes, now),
    name: new StringField('name', 100),
    cash: new BooleanField('cash').default(false),
    description: descriptionField(),
  }) as const satisfies FieldsOf<BalanceDto>;

type Fields = ReturnType<typeof fields>;

/** Columns `export` accepts, in table order; ids and system columns mean nothing outside this installation. */
const EXPORT_COLUMNS = [
  'date',
  'name',
  'original_amount',
  'original_currency',
  'amount',
  'currency',
  'cash',
  'description',
] as const;

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

export type BalanceDto = InferSelectModel<typeof balances>;
export type BalanceInsert = InferInsertModel<typeof balances>;
export type BalanceField = keyof BalanceDto;
export type BalanceListRow = BalanceDto & ConvertedColumns;

export class BalanceService extends ConvertedService<BalanceDto, BalanceInsert, Fields> {
  protected fields: Fields;
  /** Fields that make two balances the same when importing. */
  protected duplicateKey = ['date', 'name', 'original_amount', 'original_currency', 'cash', 'description'] as const;
  protected optionColumns: BalanceField[] = ['name'];
  protected searchColumns: BalanceField[] = ['date', 'original_amount', 'name', 'description'];
  protected get batchFields(): string[] {
    return ['date', 'name', 'original_currency', 'cash', 'description'];
  }
  protected exportColumns(): string[] {
    return [...EXPORT_COLUMNS];
  }
  protected defaultSort: SortSpec<BalanceDto>[] = [
    { column: 'date', order: 'desc' },
    { column: 'name', order: 'asc' },
    { column: 'id', order: 'desc' },
  ];

  constructor(
    repository: Repository<BalanceDto, BalanceInsert>,
    readRepository: ReadRepository<BalanceListRow>,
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

  /**
   * The total of Balances: the latest value of every balance up to the end of the shown period. The matching rows,
   * with the lower bound of the date range dropped, are grouped by name (its match key); of each group the row with
   * the latest date, then the highest id, counts.
   * @param filter - repository filter of the list view, with the chosen currency.
   * @returns the sum of the counted rows' amounts, those without one as unconverted, and the number of balances.
   */
  protected override summary(filter: FilterOptions<BalanceListRow>): ListSummary {
    const ranges = (filter.ranges ?? [])
      .map((range) => (range.column === 'date' ? { ...range, gte: undefined } : range))
      .filter((range) => range.gte !== undefined || range.lte !== undefined);
    const rows = this.readRepository.export({
      selection: { ...filter, ranges },
      sort: [
        { column: 'date', order: 'desc' },
        { column: 'id', order: 'desc' },
      ],
    });
    const latest = new Map<unknown, BalanceListRow>();
    for (const row of rows) {
      const key = this.fields.name.matchKey(row.name);
      if (!latest.has(key)) latest.set(key, row);
    }
    const kept = [...latest.values()];
    return {
      totalAmount: kept.reduce((sum, row) => sum + (row.amount ?? 0), 0),
      currency: String(filter.filter?.currency),
      unconverted: kept.filter((row) => row.amount === null).length,
      count: kept.length,
    };
  }
}
