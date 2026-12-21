import { sql } from 'drizzle-orm';
import { index, integer, sqliteView, text } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import { origins, versionKinds, versionSources } from './enums';

export const versions = baseTable(
  'versions',
  {
    kind: text('kind', { enum: versionKinds }).notNull(),
    source: text('source', { enum: versionSources }).notNull(),
    content: text('content').notNull(),
    items: integer('items').notNull(),
    size: integer('size').notNull(),
    hash: text('hash').notNull(),
  },
  (t) => [index('versions_kind').on(t.kind, t.id)],
);

export const versionsView = sqliteView('versions_list', {
  id: integer('id').notNull(),
  created_at: integer('created_at').notNull(),
  updated_at: integer('updated_at'),
  origin: text('origin', { enum: origins }).notNull(),
  kind: text('kind', { enum: versionKinds }).notNull(),
  source: text('source', { enum: versionSources }).notNull(),
  items: integer('items').notNull(),
  size: integer('size').notNull(),
  hash: text('hash').notNull(),
}).as(sql`select id, created_at, updated_at, origin, kind, source, items, size, hash from versions`);
