import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import { categoryTargets } from '@db';
import type { categories, SortSpec } from '@db';
import { CategoryServiceBase, StringField, BooleanField, ColorField, EnumField, UNKNOWN_CATEGORY_ID } from './core';
import type { CreateInputOf, FieldsOf, Result } from './core';

const fields = {
  name: new StringField('name', 100).unique(),
  mandatory: new BooleanField('mandatory').optional(),
  regular: new BooleanField('regular').optional(),
  color: new ColorField('color').optional(),
  // Where expenses of the category are kept; a category without a target keeps them as expenses.
  target: new EnumField('target', categoryTargets).default('expenses'),
} as const satisfies FieldsOf<CategoryDto>;

type Fields = typeof fields;

export type CategoryDto = InferSelectModel<typeof categories>;
export type CategoryInsert = InferInsertModel<typeof categories>;
export type CategoryField = keyof CategoryDto;

export const errorTargetKept = 'Categories with related expenses cannot change their target.';

/** Expense categories, with the built-in Unknown of expenses without a category. */
export class CategoryService extends CategoryServiceBase<CategoryDto, CategoryInsert, Fields> {
  protected fields = fields;
  protected searchColumns: CategoryField[] = ['name'];
  protected defaultSort: SortSpec<CategoryDto>[] = [{ column: 'name', order: 'asc' }];
  /** Whether expenses point at the category of this id; none until the expenses are added. */
  private hasExpenses: (categoryId: number) => boolean = () => false;

  /**
   * Adds the expenses, so a category they point at keeps its target.
   * @param has - whether expenses point at the category of this id.
   */
  addRecordsSource(has: (categoryId: number) => boolean): void {
    this.hasExpenses = has;
  }

  /** A category with expenses keeps its target. */
  override update(id: number, patch: Partial<CreateInputOf<Fields>>): Result<CategoryDto> {
    const stored = this.get(id);
    if (
      stored &&
      id !== UNKNOWN_CATEGORY_ID &&
      patch.target !== undefined &&
      this.matchKey('target', patch.target) !== this.matchKey('target', stored.target) &&
      this.hasExpenses(id)
    ) {
      return { ok: false, issues: [{ field: 'target', message: errorTargetKept }] };
    }
    return super.update(id, patch);
  }

  /** The target is changed one category at a time, so a category with expenses keeps it. */
  protected override get batchFields(): string[] {
    return ['mandatory', 'regular', 'color'];
  }
}
