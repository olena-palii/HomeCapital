import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import { commissionTypes } from '@db';
import type { CommissionType, InstitutionKind, commissions, ReadRepository, Repository, SortSpec } from '@db';
import { BooleanField, ConvertedService, convertibleFields, descriptionField, EnumField } from './core';
import type { ConvertedColumns, ConvertedInsert, ConvertedRow, FieldsOf, Issue } from './core';
import { errorInstitutionKind, institutionIdField } from './institutions';
import type { InstitutionService } from './institutions';
import type { CurrencyService } from './currencies';
import type { RateService } from './rates';

const fields = (currencyCodes: readonly string[], institutions: InstitutionService, now: () => Date) =>
  ({
    ...convertibleFields(currencyCodes, now),
    type: new EnumField('type', commissionTypes).default('unknown'),
    // Whether the commission was paid for investing; a `broker` commission always is. A blank value is false.
    investment: new BooleanField('investment').optional(),
    institution_id: institutionIdField('institution_id', institutions).nullable(),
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
  'investment',
  'institution',
  'description',
] as const;

/** The kind of institution each type of commission takes; `unknown` takes none. */
const INSTITUTION_KIND: Partial<Record<CommissionType, InstitutionKind>> = {
  atm: 'bank',
  banking: 'bank',
  broker: 'broker',
};

/** Why a commission of type `unknown` has no institution. */
export const errorUnknownTypeInstitution = 'Institution is not allowed for an unknown type';

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

export type CommissionDto = InferSelectModel<typeof commissions>;
export type CommissionInsert = InferInsertModel<typeof commissions>;
export type CommissionField = keyof CommissionDto;
export type CommissionListRow = CommissionDto & ConvertedColumns;

type CommissionListOptions = Parameters<ConvertedService<CommissionDto, CommissionInsert, Fields>['list']>[0];
type BaseList = ReturnType<ConvertedService<CommissionDto, CommissionInsert, Fields>['list']>;
/** The institution of a listed commission; none without one. */
type CommissionInstitution = { institution_name?: string; institution_kind?: InstitutionKind };
/** The answer of `list`: a row with an institution has its name and kind. */
type CommissionListResult = Omit<BaseList, 'items'> & { items: (BaseList['items'][number] & CommissionInstitution)[] };

export class CommissionService extends ConvertedService<CommissionDto, CommissionInsert, Fields> {
  protected fields: Fields;
  /** Fields that make two commissions the same charge when importing. */
  protected duplicateKey = [
    'date',
    'original_amount',
    'original_currency',
    'type',
    'institution_id',
    'description',
  ] as const;
  protected searchColumns: CommissionField[] = ['date', 'original_amount', 'description'];
  protected get batchFields(): string[] {
    return ['date', 'original_currency', 'type', 'investment', 'institution_id', 'description'];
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

  /** Lists commissions; a row with an institution also has its name and kind. */
  override list(options: CommissionListOptions = {}): CommissionListResult {
    const result = super.list(options);
    const byId = new Map(this.institutions.choices().map((institution) => [institution.id, institution]));
    const items = result.items.map((row) => {
      const institution = row.institution_id === null ? undefined : byId.get(row.institution_id);
      if (!institution) return row;
      return { ...row, institution_name: institution.name, institution_kind: institution.kind };
    });
    return { ...result, items };
  }

  /**
   * Distinct values of an option column over every commission; for `institution_id`, the ids of the institutions
   * the commissions point at, as text.
   * @param column - `institution_id`.
   * @returns the values, each once; empty for any other column.
   */
  override options(column: string): string[] {
    if (column !== 'institution_id') return super.options(column);
    return this.repository
      .distinct(['institution_id'])
      .filter((row) => row.institution_id !== null)
      .map((row) => String(row.institution_id));
  }

  /** Sorting by institution orders commissions by the name of the institution. */
  protected override toRepoSort(sortBy?: keyof CommissionDto, sortOrder?: 'asc' | 'desc'): SortSpec<CommissionDto>[] {
    return this.institutions.rankSort(super.toRepoSort(sortBy, sortOrder), 'institution_id', 'name');
  }

  /** The institution of a commission is of the kind its type needs. */
  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    return [...super.rowIssues(row), ...this.institutionIssues(row)];
  }

  /**
   * Checks the institution of a commission against its type.
   * @param row - parsed commission values; in import the institution is still its code or name.
   * @returns the issue when the institution is of another kind, or the type takes none.
   */
  private institutionIssues(row: Record<string, unknown>): Issue[] {
    const institution = this.institutions.find(row.institution_id);
    if (!institution) return [];
    const kind = INSTITUTION_KIND[(row.type ?? 'unknown') as CommissionType];
    if (kind === undefined) return [{ field: 'institution_id', message: errorUnknownTypeInstitution }];
    if (institution.kind === kind) return [];
    return [{ field: 'institution_id', message: errorInstitutionKind('Institution', kind) }];
  }

  /**
   * Whether any commission of these types points at an institution.
   * @param institutionId - id of the institution.
   * @param types - the commission types to look at.
   */
  hasInstitution(institutionId: number, types: CommissionType[]): boolean {
    return this.repository.find({ institution_id: institutionId }).some((row) => types.includes(row.type));
  }

  /**
   * A `broker` commission is always an investment.
   * @param row - parsed commission values.
   * @returns the row, with `investment` true for a broker commission.
   */
  protected override completeRow(row: Record<string, unknown>): Record<string, unknown> {
    return row.type === 'broker' ? { ...row, investment: true } : row;
  }

  /**
   * A commission without an institution may be sent with a `null` or blank one, as an edit sends it.
   * @param input - commission values.
   * @returns the stored commission, or the issues.
   */
  override create(input: Parameters<ConvertedService<CommissionDto, CommissionInsert, Fields>['create']>[0]) {
    const { institution_id: institution, ...rest } = input;
    return super.create(institution === null || institution === '' ? rest : input);
  }

  /**
   * Keeps `investment` true when the commission is, or becomes, a broker commission.
   * @param id - commission id.
   * @param patch - partial commission values.
   * @returns the updated commission, or the issues.
   */
  override update(
    id: number,
    patch: Parameters<ConvertedService<CommissionDto, CommissionInsert, Fields>['update']>[1],
  ) {
    // Compared as the type field compares it: a type is taken with spaces around it.
    const broker = this.matchKey('type', patch.type ?? this.get(id)?.type) === this.matchKey('type', 'broker');
    return super.update(id, broker ? { ...patch, investment: true } : patch);
  }

  /**
   * An institution set on many commissions is of the kind the type of each of them needs: the type of the patch, or
   * else its own.
   * @param selection - explicit id list, or filter DTO with optional `excludeIds`.
   * @param patch - partial commission values.
   * @returns the number of commissions updated, or the issues; nothing is changed when one commission cannot take
   * the institution.
   */
  override batchUpdate(
    selection: Parameters<ConvertedService<CommissionDto, CommissionInsert, Fields>['batchUpdate']>[0],
    patch: Parameters<ConvertedService<CommissionDto, CommissionInsert, Fields>['batchUpdate']>[1],
  ) {
    const parsed = this.parsePatch(patch);
    if (parsed.ok && this.institutions.find(parsed.data.institution_id)) {
      const selected = this.repository.export({ selection: this.toRepoSelection(selection), sort: [] });
      for (const row of selected) {
        const issues = this.institutionIssues({ type: row.type, ...parsed.data });
        if (issues.length > 0) return { ok: false as const, issues };
      }
    }
    return super.batchUpdate(selection, patch);
  }

  /**
   * Sets `investment` back to true on broker commissions a batch update left unchecked.
   * @param rows - the written rows.
   */
  protected override afterWrite(rows: CommissionDto[]): void {
    this.clearWrongInstitutions(rows);
    const unchecked = rows.filter((row) => row.type === 'broker' && !row.investment);
    if (unchecked.length > 0) {
      this.repository.update(
        unchecked.map((row) => row.id),
        { investment: true },
      );
    }
    super.afterWrite(rows);
  }

  /**
   * A batch update that changes the type leaves a commission with an institution of another kind: clears it.
   * @param rows - the written rows.
   */
  private clearWrongInstitutions(rows: CommissionDto[]): void {
    const wrong = rows.filter((row) => {
      const institution = this.institutions.find(row.institution_id);
      return institution && institution.kind !== INSTITUTION_KIND[row.type];
    });
    if (wrong.length > 0) {
      this.repository.update(
        wrong.map((row) => row.id),
        { institution_id: null },
      );
    }
  }
}
