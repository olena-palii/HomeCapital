import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { countries, SortSpec } from '@db';
import { ReadService } from './core';
import type { Field } from './core';

export type CatalogDto = InferSelectModel<typeof countries>;
export type CatalogInsert = InferInsertModel<typeof countries>;
export type CatalogField = keyof CatalogDto;

type NoUserFields = Record<never, Field>;

export class CatalogService extends ReadService<CatalogDto, CatalogInsert, NoUserFields> {
  protected fields: NoUserFields = {};
  protected searchColumns: CatalogField[] = ['code', 'name'];
  protected defaultSort: SortSpec<CatalogDto>[] = [{ column: 'code', order: 'asc' }];

  codes(): string[] {
    return this.repository.export({ selection: {}, sort: this.defaultSort }).map((row) => row.code);
  }
}
