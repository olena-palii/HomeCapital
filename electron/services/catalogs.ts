import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { countries, SortSpec } from '@db';
import { ReadService } from './core';
import type { Field } from './core';

export type CatalogDto = InferSelectModel<typeof countries>;
export type CatalogInsert = InferInsertModel<typeof countries>;
export type CatalogField = keyof CatalogDto;

/** A catalog has no fields the user sets or filters. */
type CatalogFields = Record<never, Field>;

/** A fixed catalog the app provides (countries, brokers): read only, A→Z by code, searched by code and name. */
export class CatalogService extends ReadService<CatalogDto, CatalogInsert, CatalogFields> {
  protected fields: CatalogFields = {};
  protected searchColumns: CatalogField[] = ['code', 'name'];
  protected defaultSort: SortSpec<CatalogDto>[] = [{ column: 'code', order: 'asc' }];

  /**
   * Every code of the catalog, for the fields of the records that point at it.
   * @returns the codes A→Z.
   */
  codes(): string[] {
    return this.repository.export({ selection: {}, sort: this.defaultSort }).map((row) => row.code);
  }
}
