import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import { transactionTypes } from '@db';
import type { categories, FilterOptions, Selection, SortSpec } from '@db';
import {
  ImportService,
  StringField,
  BooleanField,
  ColorField,
  EnumField,
  errorBuiltInCategoryName,
  errorImmutableCategory,
} from './core';
import type { CreateInputOf, DeleteResult, FieldsOf, FilterDtoOf, Result, TableSelection } from './core';

const fields = {
  name: new StringField('name', 100).unique(),
  mandatory: new BooleanField('mandatory').optional(),
  regular: new BooleanField('regular').optional(),
  type: new EnumField('type', transactionTypes).optional(),
  color: new ColorField('color').optional(),
} as const satisfies FieldsOf<CategoryDto>;

export type CategoryDto = InferSelectModel<typeof categories>;
export type CategoryInsert = InferInsertModel<typeof categories>;
export type CategoryField = keyof CategoryDto;

/** Id of the built-in category of expenses without a category. */
export const UNKNOWN_CATEGORY_ID = 0;

const IMMUTABLE: Result<never> = { ok: false, issues: [{ message: errorImmutableCategory }] };
const BUILT_IN_NAME: Result<never> = { ok: false, issues: [{ field: 'name', message: errorBuiltInCategoryName }] };

export class CategoryService extends ImportService<CategoryDto, CategoryInsert, typeof fields> {
  protected fields = fields;
  protected searchColumns: CategoryField[] = ['name', 'type'];
  protected defaultSort: SortSpec<CategoryDto>[] = [
    { column: 'name', order: 'asc' },
    { column: 'type', order: 'asc' },
  ];

  /** The name of Unknown is taken. */
  override create(input: CreateInputOf<typeof fields>): Result<CategoryDto> {
    if (this.isUnknownName(input.name)) return BUILT_IN_NAME;
    return super.create(input);
  }

  /** Unknown cannot be changed, and no category can take its name. */
  override update(id: number, patch: Partial<CreateInputOf<typeof fields>>): Result<CategoryDto> {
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
    const unknown = this.get(UNKNOWN_CATEGORY_ID) as CategoryDto;
    return this.matchKey('name', name) === this.matchKey('name', unknown.name);
  }

  /** Unknown lives outside the user's categories: no filter matches it. */
  protected override toRepoFilter(filter: FilterDtoOf<typeof fields>): FilterOptions<CategoryDto> {
    return { ...super.toRepoFilter(filter), excludeIds: [UNKNOWN_CATEGORY_ID] };
  }

  /** Unknown lives outside the user's categories: no selection holds it. */
  protected override toRepoSelection(
    selection: TableSelection<FilterDtoOf<typeof fields>, CategoryDto>,
  ): Selection<CategoryDto> {
    const repo = super.toRepoSelection(selection);
    if (Array.isArray(repo)) return repo.filter((id) => id !== UNKNOWN_CATEGORY_ID);
    return { ...repo, excludeIds: [...(repo.excludeIds ?? []), UNKNOWN_CATEGORY_ID] };
  }

  /**
   * Categories the expense Category field offers.
   * @returns every category sorted by name, then Unknown.
   */
  choices(): CategoryDto[] {
    const others = this.repository.export({ selection: this.toRepoFilter({}), sort: this.toRepoSort() });
    return [...others, this.get(UNKNOWN_CATEGORY_ID) as CategoryDto];
  }
}
