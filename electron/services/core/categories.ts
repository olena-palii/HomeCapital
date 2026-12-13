import type { FilterOptions, Selection } from '@db';
import { ImportService } from './service';
import type { DeleteResult, TableSelection } from './service';
import { errorBuiltInCategoryName, errorImmutableCategory } from './errors';
import { distinctColor } from './colors';
import type { Result } from './errors';
import type { CreateInputOf, Field, FilterDtoOf } from './fields';

/** Id of the built-in Unknown category in every category table. */
export const UNKNOWN_CATEGORY_ID = 0;

const IMMUTABLE: Result<never> = { ok: false, issues: [{ message: errorImmutableCategory }] };
const BUILT_IN_NAME: Result<never> = { ok: false, issues: [{ field: 'name', message: errorBuiltInCategoryName }] };

/**
 * A category table with a built-in Unknown (id `UNKNOWN_CATEGORY_ID`) that takes records without a category: hidden
 * from lists, filters, and selections, never changed or deleted, and its name taken.
 */
export abstract class CategoryServiceBase<
  TRow extends { id: number; name: string },
  TInsert,
  TFields extends Record<string, Field> & { name: Field },
> extends ImportService<TRow, TInsert, TFields> {
  /** Every category table names its rows "categories" when one cannot be deleted. */
  protected override get rowsName(): string {
    return 'categories';
  }

  /** A category a result of a rule or the categories of Vacations point at names the rules, not their tables. */
  protected override referencedMessage(referencedBy: string): string {
    const ofRules = referencedBy === 'rule_results' || referencedBy === 'rule_categories';
    return super.referencedMessage(ofRules ? 'rules' : referencedBy);
  }

  /** A category another service's import adds gets a color of its own, unlike the other categories. */
  override createImported(input: CreateInputOf<TFields>): Result<TRow> {
    return super.createImported(this.withColors([input])[0]);
  }

  /** Imported categories without a color each get one of their own, unlike the stored ones and each other. */
  protected override completeRows(rows: Record<string, unknown>[]): Record<string, unknown>[] {
    return this.withColors(super.completeRows(rows));
  }

  /**
   * A new color for a category: clear, not grey, and far from the colors of every category.
   * @returns `#rrggbb`.
   */
  randomColor(): string {
    return distinctColor(this.storedColors());
  }

  /** The colors of every stored category, the built-in Unknown included. */
  private storedColors(): string[] {
    return this.repository
      .export({ selection: {}, sort: [] })
      .map((row) => (row as unknown as { color: string }).color);
  }

  /**
   * Gives every row without a color a new one, far from the colors stored and those given to the rows before it.
   * @param rows - category values.
   * @returns the rows with colors.
   */
  private withColors(rows: Record<string, unknown>[]): Record<string, unknown>[] {
    if (!('color' in this.fields) || rows.every((row) => row.color !== undefined)) return rows;
    const used = this.storedColors();
    return rows.map((row) => {
      if (row.color !== undefined) return row;
      const color = distinctColor(used);
      used.push(color);
      return { ...row, color };
    });
  }

  /** The name of Unknown is taken. */
  override create(input: CreateInputOf<TFields>): Result<TRow> {
    if (this.isUnknownName(input.name)) return BUILT_IN_NAME;
    return super.create(input);
  }

  /** Unknown cannot be changed, and no category can take its name. */
  override update(id: number, patch: Partial<CreateInputOf<TFields>>): Result<TRow> {
    if (id === UNKNOWN_CATEGORY_ID) return IMMUTABLE;
    if (this.isUnknownName(patch.name)) return BUILT_IN_NAME;
    return super.update(id, patch);
  }

  /** Unknown cannot be deleted. */
  override delete(id: number): Result<DeleteResult> {
    if (id === UNKNOWN_CATEGORY_ID) return IMMUTABLE;
    return super.delete(id);
  }

  /**
   * Whether a name is the name of Unknown, compared like every category name.
   * @param name - name to check; anything but text is not.
   */
  private isUnknownName(name: unknown): boolean {
    if (typeof name !== 'string') return false;
    const unknown = this.get(UNKNOWN_CATEGORY_ID) as TRow;
    return this.matchKey('name', name) === this.matchKey('name', unknown.name);
  }

  /** Unknown lives outside the user's categories: no filter matches it. */
  protected override toRepoFilter(filter: FilterDtoOf<TFields>): FilterOptions<TRow> {
    return { ...super.toRepoFilter(filter), excludeIds: [UNKNOWN_CATEGORY_ID] };
  }

  /** Unknown lives outside the user's categories: no selection holds it. */
  protected override toRepoSelection(selection: TableSelection<FilterDtoOf<TFields>, TRow>): Selection<TRow> {
    const repo = super.toRepoSelection(selection);
    if (Array.isArray(repo)) return repo.filter((id) => id !== UNKNOWN_CATEGORY_ID);
    return { ...repo, excludeIds: [...(repo.excludeIds ?? []), UNKNOWN_CATEGORY_ID] };
  }

  /**
   * Categories the Category field of the records offers.
   * @returns every category sorted by name, then Unknown.
   */
  choices(): TRow[] {
    const others = this.repository.export({ selection: this.toRepoFilter({}), sort: this.toRepoSort() });
    return [...others, this.get(UNKNOWN_CATEGORY_ID) as TRow];
  }
}
