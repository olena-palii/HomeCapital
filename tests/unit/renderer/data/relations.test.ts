import { describe, expect, it } from 'vitest';
import { linkTables, memoryDb } from '@db';
import { methods } from '@ipc/contract';
import { relationLabel, relationNoun } from '../../../../src/pages/data/relations';

const TABLE_OF_SERVICE_WHOSE_RELATIONS_A_PAGE_SHOWS: Record<string, string> = {
  categories: 'categories',
  incomeCategories: 'income_categories',
  institutions: 'institutions',
  stocks: 'stocks',
  accounts: 'accounts',
  cryptoCurrencies: 'crypto_currencies',
  statementImports: 'statement_imports',
  transactions: 'transactions',
};

function tablesARelationCanName(): string[] {
  const { $client } = memoryDb();
  const shown = Object.entries(methods)
    .filter(([, names]) => (names as readonly string[]).includes('relations'))
    .map(([service]) => {
      const table = TABLE_OF_SERVICE_WHOSE_RELATIONS_A_PAGE_SHOWS[service];
      if (!table) throw new Error(`No table for the relations of ${service}`);
      return table;
    });
  const tables = $client.prepare("select name from sqlite_master where type = 'table'").all() as { name: string }[];
  const keepsRelatedRowFromBeingDeleted = (key: { table: string; on_delete: string }) =>
    shown.includes(key.table) && key.on_delete === 'NO ACTION';
  const referencing = tables.flatMap(({ name }) =>
    ($client.prepare(`pragma foreign_key_list('${name}')`).all() as { table: string; on_delete: string }[])
      .filter(keepsRelatedRowFromBeingDeleted)
      .map(() => (name === 'transfer_sides' ? 'transfers' : name)),
  );
  const addedOrNamedByServicesInPlaceOfTheirSides = ['statement_imports', 'transfers'];
  return [...new Set([...referencing, ...linkTables, ...addedOrNamedByServicesInPlaceOfTheirSides])].sort();
}

describe('relationLabel', () => {
  it('names the records of every table a relation can name in words, never by the name of the table', () => {
    const unnamed = tablesARelationCanName().filter((table) => relationNoun(table) === undefined);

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
