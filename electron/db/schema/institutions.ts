import { text } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import { institutionKinds } from './enums';

/** Where money is held and who charges fees: the built-in Cash, banks, and brokers. */
export const institutions = baseTable('institutions', {
  code: text('code').unique(),
  name: text('name').notNull().unique(),
  kind: text('kind', { enum: institutionKinds }).notNull(),
});
