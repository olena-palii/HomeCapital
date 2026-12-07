import { describe, expect, it } from 'vitest';
import { linksSetup, unwrap } from './helpers';

describe('TransactionLinkService and the six tables', () => {
  it('a dividend takes the broker of the account of the transaction', () => {
    const { services, ibkr, gold, link } = linksSetup();
    const other = unwrap(services.institutions.create({ name: 'Degiro', kind: 'broker', code: 'DEGIRO' }));

    const { id } = link('Dividend', 'dividends', { original_amount: 30, stock: 'AAPL', broker_id: other.id });

    expect(services.dividends.get(id)).toMatchObject({ broker_id: ibkr.id, account_id: gold.id });
  });

  it('a record of each of the six tables is made and listed among the records of its transaction', () => {
    const { services, food, salary, main, tx, link } = linksSetup();
    const salaryTx = tx('Salary');
    // Made oldest first in the order they are listed, whether or not a second passes between them.
    link('Salary', 'expenses', { original_amount: 10, category_id: food.id });
    link('Salary', 'incomes', { original_amount: 1000, category_id: salary.id });
    link('Salary', 'taxes', { original_amount: 150, withheld: true, type: 'tax' });
    link('Salary', 'commissions', { original_amount: 20, type: 'banking' });
    link('Salary', 'transfers', {
      sent_amount: 20,
      to_account_id: main.id,
      received_date: '2026-03-10',
      received_amount: 20,
      received_currency: 'EUR',
    });
    link('Dividend', 'dividends', { original_amount: 30, stock: 'AAPL' });

    const records = unwrap(services.transactionLinks.records(salaryTx)).records;
    expect(
      records.map(({ table, direction, original_amount, adds, label }) => [
        table,
        direction,
        original_amount,
        adds,
        label,
      ]),
    ).toEqual([
      ['expenses', undefined, 10, -10, 'Food'],
      ['incomes', undefined, 1000, 1000, 'Salary'],
      ['taxes', undefined, 150, -150, 'Tax'],
      ['commissions', undefined, 20, -20, 'Banking'],
      ['transfers', 'outgoing', 20, -20, 'Monobank - Main 26••••5678'],
    ]);
    expect(unwrap(services.transactionLinks.records(tx('Dividend'))).records).toMatchObject([
      { table: 'dividends', original_amount: 30, adds: 30, label: 'AAPL' },
    ]);
  });
});
