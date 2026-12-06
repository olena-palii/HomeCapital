import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import { categoryIcons, defaultCategoryIcon } from '@db';
import type { categories, SortSpec } from '@db';
import { CategoryServiceBase, StringField, BooleanField, ColorField, EnumField } from './core';
import type { FieldsOf } from './core';

/** The icon of a category of expenses or of incomes: one of the category icons, `tag` when none is given. */
export function categoryIconField() {
  return new EnumField('icon', categoryIcons, 'one of the category icons').verbatim().default(defaultCategoryIcon);
}

const fields = {
  name: new StringField('name', 100).unique(),
  mandatory: new BooleanField('mandatory').optional(),
  regular: new BooleanField('regular').optional(),
  color: new ColorField('color').optional(),
  icon: categoryIconField(),
} as const satisfies FieldsOf<CategoryDto>;

type Fields = typeof fields;

export type CategoryDto = InferSelectModel<typeof categories>;
export type CategoryInsert = InferInsertModel<typeof categories>;
export type CategoryField = keyof CategoryDto;

/** Expense categories, with the built-in Unknown of expenses without a category. */
export class CategoryService extends CategoryServiceBase<CategoryDto, CategoryInsert, Fields> {
  protected fields = fields;
  protected searchColumns: CategoryField[] = ['name'];
  protected defaultSort: SortSpec<CategoryDto>[] = [{ column: 'name', order: 'asc' }];
}
