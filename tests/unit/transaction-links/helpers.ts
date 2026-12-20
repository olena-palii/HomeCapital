import { unwrap } from '../helpers';
import { addAccount, HEADER, importInto, row, setup } from '../transactions/helpers';
import type { Services } from '../transactions/helpers';
import type { DrizzleDB } from '@db';

export { unwrap };
export type { Services };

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
  const tx = (description: string) => {
    const found = services.transactions.list({ size: 100 }).items.find((t) => t.bank_description === description);
    if (!found) throw new Error(`No transaction ${description}`);
    return found.id;
  };
  const statusOf = (id: number) =>
    services.transactions.list({ currency: 'EUR', size: 100 }).items.find((t) => t.id === id)?.status;
  const link = (description: string, table: Parameters<Services['transactionLinks']['create']>[1], input = {}) =>
    unwrap(services.transactionLinks.create(tx(description), table, input));
  return { ...base, food, salary, ibkr, gold, tx, statusOf, link };
}
