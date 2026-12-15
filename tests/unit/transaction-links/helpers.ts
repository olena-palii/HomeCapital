import { unwrap } from '../helpers';
import { addAccount, HEADER, importInto, row, setup } from '../transactions/helpers';
import type { Services } from '../transactions/helpers';
import type { DrizzleDB } from '@db';

export { unwrap };
export type { Services };

/**
 * Services with the bank Monobank, its EUR card Black and multi-currency account Main, the broker IBKR with its USD
 * account Gold, the category Food, the income category Salary, and a statement of Black:
 * `-45 Groceries`, `+800 Salary`, `+12 Money back`, `-105 Purchase`, `-300 To savings`, and `0 Card check`, all on
 * 2026-03-10, and `+30 Dividend` in USD on Gold.
 * @param db - the database: a new one in memory when not given.
 */
export function linksSetup(db?: DrizzleDB) {
  const base = setup(db);
  const { services, mono, black } = base;
  const food = unwrap(services.categories.create({ name: 'Food' }));
  const salary = unwrap(services.incomeCategories.create({ name: 'Salary' }));
  const ibkr = unwrap(services.institutions.create({ name: 'IBKR', kind: 'broker', code: 'IBKR' }));
  const gold = addAccount(services, { institution_id: ibkr.id, name: 'Gold', currency: 'USD' });
  importInto(services, mono.id, black.id, [
    HEADER,
    row({ bank_description: 'Groceries', original_amount: '-45' }),
    row({ bank_description: 'Salary', original_amount: '800' }),
    row({ bank_description: 'Money back', original_amount: '12' }),
    row({ bank_description: 'Purchase', original_amount: '-105' }),
    row({ bank_description: 'To savings', original_amount: '-300' }),
    row({ bank_description: 'Card check', original_amount: '0' }),
  ]);
  importInto(services, ibkr.id, gold.id, [
    HEADER,
    row({ bank_description: 'Dividend', original_amount: '30', original_currency: 'USD' }),
  ]);
  /** The id of the transaction of this bank description. */
  const tx = (description: string) => {
    const found = services.transactions.list({ size: 100 }).items.find((t) => t.bank_description === description);
    if (!found) throw new Error(`No transaction ${description}`);
    return found.id;
  };
  /** The status of a transaction, as the list in EUR gives it. */
  const statusOf = (id: number) =>
    services.transactions.list({ currency: 'EUR', size: 100 }).items.find((t) => t.id === id)?.status;
  /** Makes a record of a table of a transaction. */
  const link = (description: string, table: Parameters<Services['transactionLinks']['create']>[1], input = {}) =>
    unwrap(services.transactionLinks.create(tx(description), table, input));
  return { ...base, food, salary, ibkr, gold, tx, statusOf, link };
}
