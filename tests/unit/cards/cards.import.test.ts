import { describe, it, expect } from 'vitest';
import type { CardField } from '@services';
import { unwrap } from '../helpers';
import { addCard, setup } from './helpers';

const COLUMNS = ['institution', 'account', 'account_number', 'name', 'currency', 'last_four', 'status'];

describe('CardService import and export', () => {
  it('import and export of cards name the account by institution, name, and number', () => {
    const { services, uah, main } = setup();
    addCard(services, { account_id: uah.id, currency: 'UAH', last_four: '0411', status: 'closed' });
    addCard(services, { account_id: main.id, name: 'Universal', last_four: '4410' });
    const { exportColumns, importFields } = services.cards.describe();
    expect(exportColumns).toEqual(COLUMNS);
    expect(importFields).toEqual({
      required: ['name', 'last_four'],
      optional: ['institution', 'account', 'account_number', 'currency', 'status'],
    });
    const file = unwrap(services.cards.export({ sortBy: 'id', sortOrder: 'asc' }, COLUMNS as CardField[]));
    expect(file).toEqual([
      COLUMNS,
      ['Monobank', 'UAH', 'UA44 1234 5600 0000 0012 3456 0005', 'Black', 'UAH', '0411', 'Closed'],
      ['Monobank', 'Main', '4711223344/2010', 'Universal', 'Multi-currency', '4410', 'Active'],
    ]);

    unwrap(services.cards.batchDelete({}));
    expect(services.cards.import(file)).toMatchObject({ imported: 2, failed: 0 });
    expect(
      services.cards.list({ sortBy: 'id', sortOrder: 'asc' }).items.map((card) => [card.account_id, card.name]),
    ).toEqual([
      [uah.id, 'Black'],
      [main.id, 'Universal'],
    ]);

    const result = services.cards.import([
      COLUMNS,
      ['Monobank', '', '3344', 'Gold', '', '1111', ''],
      ['Monobank', 'Savings', '', 'Gold', '', '2222', ''],
      ['', '', '', 'Gold', '', '3333', ''],
    ]);
    expect(result).toMatchObject({ imported: 1, failed: 2 });
    expect(result.failedRows.map((row) => row[row.length - 1])).toEqual([
      'Error',
      "Couldn't find the account by institution=Monobank, name=Savings",
      'Account is required',
    ]);
    expect(result.failedRows[0]).toEqual([...COLUMNS, 'Error']);
  });
});
