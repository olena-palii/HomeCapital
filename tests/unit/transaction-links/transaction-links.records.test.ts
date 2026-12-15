import { describe, expect, it } from 'vitest';
import { linksSetup, unwrap } from './helpers';

describe('TransactionLinkService records and of', () => {
  it('records of a transaction answer its status, what is linked, the remainder, and each record with its label and times', () => {
    const { services, salary, tx, link } = linksSetup();
    const income = link('Salary', 'incomes', { original_amount: 1000, category_id: salary.id, description: 'March' });
    const stored = services.incomes.get(income.id);

    expect(unwrap(services.transactionLinks.records(tx('Salary')))).toEqual({
      status: 'pending',
      amount: 800,
      currency: 'EUR',
      linked: 1000,
      remainder: -200,
      records: [
        {
          table: 'incomes',
          id: income.id,
          original_amount: 1000,
          adds: 1000,
          description: 'March',
          label: 'Salary',
          created_at: stored?.created_at,
          updated_at: stored?.updated_at,
          splittable: true,
        },
      ],
    });
    expect(unwrap(services.transactionLinks.records(tx('Card check')))).toMatchObject({
      status: 'pending',
      linked: 0,
      remainder: 0,
      records: [],
    });
    expect(services.transactionLinks.records(999).ok).toBe(false);
  });

  it('of gives the transaction of a record with its status, and nothing for a record without one', () => {
    const { services, food, main, tx, link } = linksSetup();
    const expense = link('Groceries', 'expenses', { original_amount: 45, category_id: food.id });
    const transfer = link('To savings', 'transfers', {
      sent_amount: 300,
      to_account_id: main.id,
      received_date: '2026-03-10',
      received_amount: 300,
      received_currency: 'EUR',
    });
    const typed = unwrap(
      services.expenses.create({
        date: '2026-03-10',
        original_amount: 5,
        original_currency: 'EUR',
        category_id: food.id,
      }),
    );

    expect(services.transactionLinks.of('expenses', expense.id)).toEqual({
      id: tx('Groceries'),
      status: 'approved',
      bank_description: 'Groceries',
      bank_counterparty: null,
      bank_original_amount: null,
      bank_original_currency: null,
    });
    expect(services.transactionLinks.of('transfers', transfer.id, 'outgoing')).toMatchObject({ id: tx('To savings') });
    expect(services.transactionLinks.of('transfers', transfer.id, 'incoming')).toBeNull();
    expect(services.transactionLinks.of('expenses', typed.id)).toBeNull();
  });

  it('deleting a linked record makes its transaction pending again', () => {
    const { services, food, tx, statusOf, link } = linksSetup();
    const expense = link('Groceries', 'expenses', { original_amount: 45, category_id: food.id });
    expect(statusOf(tx('Groceries'))).toBe('approved');

    unwrap(services.expenses.delete(expense.id));

    expect(statusOf(tx('Groceries'))).toBe('pending');
    expect(unwrap(services.transactionLinks.records(tx('Groceries'))).records).toEqual([]);
  });
});
