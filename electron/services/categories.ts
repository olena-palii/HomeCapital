import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import { transactionTypes } from '@db';
import type { categories, SortSpec } from '@db';
import { ImportService, StringField, BooleanField, ColorField, EnumField, transactionTypeAliases } from './core';
import type { FieldsOf } from './core';

const fields = {
  name: new StringField('name', 100),
  mandatory: new BooleanField('mandatory').optional(),
  regular: new BooleanField('regular').optional(),
  type: new EnumField('type', transactionTypes, transactionTypeAliases).optional(),
  color: new ColorField('color').optional(),
} as const satisfies FieldsOf<CategoryDto>;

export type CategoryDto = InferSelectModel<typeof categories>;
export type CategoryInsert = InferInsertModel<typeof categories>;
export type CategoryField = keyof CategoryDto;

export class CategoryService extends ImportService<CategoryDto, CategoryInsert, typeof fields> {
  protected fields = fields;
  protected searchColumns: CategoryField[] = ['name', 'type'];
  protected defaultSort: SortSpec<CategoryDto>[] = [
    { column: 'name', order: 'asc' },
    { column: 'type', order: 'asc' },
  ];
}
