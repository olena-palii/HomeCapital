import { describe, expect, it } from 'vitest';
import { linkTables, memoryDb } from '@db';
import { methods } from '@ipc/contract';
import { relationLabel, relationNoun } from '../../../../src/pages/data/relations';

/** The table of each service whose related records a page shows. */
const TABLE_OF: Record<string, string> = {
  categories: 'categories',
  incomeCategories: 'income_categories',
  institutions: 'institutions',
  stocks: 'stocks',
  accounts: 'accounts',
  cryptoCurrencies: 'crypto_currencies',
  statementImports: 'statement_imports',
  transactions: 'transactions',
};

/**
 * Every table a relation can name: those that keep a row of a table with related records from being deleted (a
 * foreign key without `ON DELETE CASCADE` or `SET NULL`), the records of a transaction, and the statement imports and
 * transfers that services add or name in place of their sides.
 */
function namedTables(): string[] {
  const { $client } = memoryDb();
  const shown = Object.entries(methods)
    .filter(([, names]) => (names as readonly string[]).includes('relations'))
    .map(([service]) => {
      const table = TABLE_OF[service];
      if (!table) throw new Error(`No table for the relations of ${service}`);
      return table;
    });
  const tables = $client.prepare("select name from sqlite_master where type = 'table'").all() as { name: string }[];
  const referencing = tables.flatMap(({ name }) =>
    ($client.prepare(`pragma foreign_key_list('${name}')`).all() as { table: string; on_delete: string }[])
      .filter((key) => shown.includes(key.table) && key.on_delete === 'NO ACTION')
      .map(() => (name === 'transfer_sides' ? 'transfers' : name)),
  );
  return [...new Set([...referencing, ...linkTables, 'statement_imports', 'transfers'])].sort();
}

describe('relationLabel', () => {
  it('names the records of every table a relation can name in words, never by the name of the table', () => {
    const unnamed = namedTables().filter((table) => relationNoun(table) === undefined);

    expect(unnamed).toEqual([]);
  });

  it('names the records of the rules and of the debts as the other labels are written', () => {
    const label = (table: string) => relationLabel({ table, count: 2, currencies: [] });

    expect(['debt_records', 'rule_results', 'rule_categories'].map(label)).toEqual([
      '2 debt records',
      '2 results',
      '2 Vacations categories',
    ]);
  });
});
