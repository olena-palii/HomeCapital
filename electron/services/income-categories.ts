import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { incomeCategories, SortSpec } from '@db';
import { CategoryServiceBase, StringField, ColorField } from './core';
import type { FieldsOf } from './core';

const fields = {
  name: new StringField('name', 100).unique(),
  color: new ColorField('color').optional(),
} as const satisfies FieldsOf<IncomeCategoryDto>;

export type IncomeCategoryDto = InferSelectModel<typeof incomeCategories>;
export type IncomeCategoryInsert = InferInsertModel<typeof incomeCategories>;
export type IncomeCategoryField = keyof IncomeCategoryDto;

/** Income categories, with the built-in Unknown of incomes without a category. */
export class IncomeCategoryService extends CategoryServiceBase<IncomeCategoryDto, IncomeCategoryInsert, typeof fields> {
  protected fields = fields;
  protected searchColumns: IncomeCategoryField[] = ['name'];
  protected defaultSort: SortSpec<IncomeCategoryDto>[] = [{ column: 'name', order: 'asc' }];
}
