import type { FilterOptions, Selection } from '@db';
import { ImportService } from './service';
import type { DeleteResult, TableSelection } from './service';
import { errorBuiltInCategoryName, errorImmutableCategory } from './errors';
import { distinctColor } from './colors';
import type { Result } from './errors';
import type { CreateInputOf, Field, FilterDtoOf } from './fields';

export const UNKNOWN_CATEGORY_ID = 0;

const RULE_TABLES = ['rule_results', 'rule_categories'];

const IMMUTABLE: Result<never> = { ok: false, issues: [{ message: errorImmutableCategory }] };
const BUILT_IN_NAME: Result<never> = { ok: false, issues: [{ field: 'name', message: errorBuiltInCategoryName }] };

export abstract class CategoryServiceBase<
  TRow extends { id: number; name: string },
  TInsert,
  TFields extends Record<string, Field> & { name: Field },
> extends ImportService<TRow, TInsert, TFields> {
  protected override get rowsName(): string {
    return 'categories';
  }

  protected override referencedMessage(referencedBy: string): string {
    return super.referencedMessage(RULE_TABLES.includes(referencedBy) ? 'rules' : referencedBy);
  }

  override createImported(input: CreateInputOf<TFields>): Result<TRow> {
    return super.createImported(this.withColors([input])[0]);
  }

  protected override completeRows(rows: Record<string, unknown>[]): Record<string, unknown>[] {
    return this.withColors(super.completeRows(rows));
  }

  randomColor(): string {
    return distinctColor(this.storedColorsWithUnknown());
  }

  private storedColorsWithUnknown(): string[] {
    return this.repository
      .export({ selection: {}, sort: [] })
      .map((row) => (row as unknown as { color: string }).color);
  }

  private withColors(rows: Record<string, unknown>[]): Record<string, unknown>[] {
    if (!('color' in this.fields) || rows.every((row) => row.color !== undefined)) return rows;
    const used = this.storedColorsWithUnknown();
    return rows.map((row) => {
      if (row.color !== undefined) return row;
      const color = distinctColor(used);
      used.push(color);
      return { ...row, color };
    });
  }

  override create(input: CreateInputOf<TFields>): Result<TRow> {
    if (this.isUnknownName(input.name)) return BUILT_IN_NAME;
    return super.create(input);
  }

  override update(id: number, patch: Partial<CreateInputOf<TFields>>): Result<TRow> {
    if (id === UNKNOWN_CATEGORY_ID) return IMMUTABLE;
    if (this.isUnknownName(patch.name)) return BUILT_IN_NAME;
    return super.update(id, patch);
  }

  override delete(id: number): Result<DeleteResult> {
    if (id === UNKNOWN_CATEGORY_ID) return IMMUTABLE;
    return super.delete(id);
  }

  private isUnknownName(name: unknown): boolean {
    if (typeof name !== 'string') return false;
    const unknown = this.get(UNKNOWN_CATEGORY_ID) as TRow;
    return this.matchKey('name', name) === this.matchKey('name', unknown.name);
  }

  protected override toRepoFilter(filter: FilterDtoOf<TFields>): FilterOptions<TRow> {
    return { ...super.toRepoFilter(filter), excludeIds: [UNKNOWN_CATEGORY_ID] };
  }

  protected override toRepoSelection(selection: TableSelection<FilterDtoOf<TFields>, TRow>): Selection<TRow> {
    const repo = super.toRepoSelection(selection);
    if (Array.isArray(repo)) return repo.filter((id) => id !== UNKNOWN_CATEGORY_ID);
    return { ...repo, excludeIds: [...(repo.excludeIds ?? []), UNKNOWN_CATEGORY_ID] };
  }

  choices(): TRow[] {
    const others = this.repository.export({ selection: this.toRepoFilter({}), sort: this.toRepoSort() });
    return [...others, this.get(UNKNOWN_CATEGORY_ID) as TRow];
  }
}
