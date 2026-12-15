import { describe, expect, it } from 'vitest';
import { linksSetup, unwrap } from './helpers';

describe('TransactionLinkService.split', () => {
  it('split of an expense makes a part of the same transaction with its category and description, takes its amount off the expense, and the transaction stays approved', () => {
    const { services, food, tx, statusOf, link } = linksSetup();
    const { id } = link('Groceries', 'expenses', { original_amount: 45, category_id: food.id, description: 'Weekly' });
    const expense = services.expenses.get(id)!;

    const part = unwrap(services.transactionLinks.split('expenses', id, { ...expense, original_amount: 15 }));

    expect(services.expenses.get(id)).toMatchObject({ original_amount: 30, category_id: food.id });
    expect(services.expenses.get(part.id)).toMatchObject({
      original_amount: 15,
      category_id: food.id,
      description: 'Weekly',
      transaction_id: tx('Groceries'),
    });
    expect(statusOf(tx('Groceries'))).toBe('approved');
  });

  it('split of an income and of a tax gives the part their category, or their type and base, which the values sent may change', () => {
    const { services, salary, tx, statusOf, link } = linksSetup();
    const bonus = unwrap(services.incomeCategories.create({ name: 'Bonus' }));
    const income = link('Salary', 'incomes', { original_amount: 1000, category_id: salary.id });
    const tax = link('Salary', 'taxes', { original_amount: 200, type: 'tax', base: 'incomes', withheld: true });

    const kept = unwrap(
      services.transactionLinks.split('incomes', income.id, { original_amount: 100, category_id: salary.id }),
    );
    const changed = unwrap(
      services.transactionLinks.split('incomes', income.id, { original_amount: 50, category_id: bonus.id }),
    );
    const taxPart = unwrap(
      services.transactionLinks.split('taxes', tax.id, {
        original_amount: 20,
        type: 'tax',
        base: 'incomes',
        withheld: true,
      }),
    );
    const military = unwrap(
      services.transactionLinks.split('taxes', tax.id, {
        original_amount: 30,
        type: 'military',
        base: 'incomes',
        withheld: true,
      }),
    );

    expect(services.incomes.get(income.id)).toMatchObject({ original_amount: 850, category_id: salary.id });
    expect(services.incomes.get(kept.id)).toMatchObject({ original_amount: 100, category_id: salary.id });
    expect(services.incomes.get(changed.id)).toMatchObject({ original_amount: 50, category_id: bonus.id });
    expect(services.taxes.get(tax.id)).toMatchObject({ original_amount: 150, type: 'tax', base: 'incomes' });
    expect(services.taxes.get(taxPart.id)).toMatchObject({ original_amount: 20, type: 'tax', base: 'incomes' });
    expect(services.taxes.get(military.id)).toMatchObject({ original_amount: 30, type: 'military' });
    expect(statusOf(tx('Salary'))).toBe('approved');
  });

  it('a part of the whole amount or more fails with Must be less than, and one of 0 or below fails with Must be greater than 0, and nothing is written', () => {
    const { services, food, tx, link } = linksSetup();
    const { id } = link('Groceries', 'expenses', { original_amount: 45, category_id: food.id });
    const split = (original_amount: number) =>
      services.transactionLinks.split('expenses', id, { original_amount, category_id: food.id });

    expect(split(45)).toEqual({
      ok: false,
      issues: [{ field: 'original_amount', message: 'Must be less than 45.00' }],
    });
    expect(split(60)).toEqual({
      ok: false,
      issues: [{ field: 'original_amount', message: 'Must be less than 45.00' }],
    });
    expect(split(0)).toEqual({ ok: false, issues: [{ field: 'original_amount', message: 'Must be greater than 0' }] });
    expect(split(-5)).toEqual({ ok: false, issues: [{ field: 'original_amount', message: 'Must be greater than 0' }] });

    expect(services.expenses.get(id)).toMatchObject({ original_amount: 45 });
    expect(unwrap(services.transactionLinks.records(tx('Groceries'))).records).toHaveLength(1);
  });

  it('a part of a part splits it again, and the three add up to the transaction', () => {
    const { services, food, tx, statusOf, link } = linksSetup();
    const pharmacy = unwrap(services.categories.create({ name: 'Pharmacy' }));
    const { id } = link('Groceries', 'expenses', { original_amount: 45, category_id: food.id });

    const part = unwrap(
      services.transactionLinks.split('expenses', id, { original_amount: 15, category_id: pharmacy.id }),
    );
    const third = unwrap(
      services.transactionLinks.split('expenses', part.id, { original_amount: 5, category_id: pharmacy.id }),
    );

    expect(services.expenses.get(id)).toMatchObject({ original_amount: 30 });
    expect(services.expenses.get(part.id)).toMatchObject({ original_amount: 10 });
    expect(services.expenses.get(third.id)).toMatchObject({ original_amount: 5 });
    const records = unwrap(services.transactionLinks.records(tx('Groceries')));
    expect(records).toMatchObject({ status: 'approved', linked: -45, remainder: 0 });
    expect(records.records).toHaveLength(3);
    expect(statusOf(tx('Groceries'))).toBe('approved');
  });

  it('the record split keeps its refunds and its fees, and the part is linked to nothing', () => {
    const { services, food, salary, link } = linksSetup();
    const expense = link('Groceries', 'expenses', { original_amount: 45, category_id: food.id });
    const refund = link('Money back', 'expenses', { original_amount: -12, category_id: food.id });
    unwrap(services.refunds.link('expenses', refund.id, expense.id));
    const income = link('Salary', 'incomes', { original_amount: 1000, category_id: salary.id });
    const tax = link('Salary', 'taxes', { original_amount: 200, type: 'tax', withheld: true });
    unwrap(services.fees.link('taxes', [tax.id], 'incomes', income.id));

    const expensePart = unwrap(
      services.transactionLinks.split('expenses', expense.id, {
        ...services.expenses.get(expense.id),
        original_amount: 15,
      }),
    );
    const incomePart = unwrap(
      services.transactionLinks.split('incomes', income.id, {
        ...services.incomes.get(income.id),
        original_amount: 300,
      }),
    );
    const taxPart = unwrap(
      services.transactionLinks.split('taxes', tax.id, { ...services.taxes.get(tax.id), original_amount: 50 }),
    );

    expect(services.expenses.get(refund.id)).toMatchObject({ refund_of_id: expense.id });
    expect(services.refunds.refundsOf('expenses', [expensePart.id])).toEqual([]);
    expect(services.expenses.get(expensePart.id)).toMatchObject({ refund_of_id: null });
    expect(services.fees.chargedOn('incomes', [income.id]).map((fee) => fee.id)).toEqual([tax.id]);
    expect(services.fees.chargedOn('incomes', [incomePart.id])).toEqual([]);
    expect(services.taxes.get(tax.id)).toMatchObject({ income_id: income.id, original_amount: 150 });
    expect(services.taxes.get(taxPart.id)).toMatchObject({ income_id: null, original_amount: 50 });
  });

  it('a linked refund, a record without a transaction, and a record of another table cannot be split', () => {
    const { services, food, black, tx, link } = linksSetup();
    const expense = link('Groceries', 'expenses', { original_amount: 45, category_id: food.id });
    const refund = link('Money back', 'expenses', { original_amount: -12, category_id: food.id });
    unwrap(services.refunds.link('expenses', refund.id, expense.id));
    const typed = unwrap(
      services.expenses.create({
        date: '2026-03-10',
        original_amount: 20,
        original_currency: 'EUR',
        account_id: black.id,
        category_id: food.id,
      }),
    );
    const commission = link('Purchase', 'commissions', { original_amount: 105, type: 'banking' });
    const fail = (message: string) => ({ ok: false, issues: [{ message }] });

    expect(services.transactionLinks.split('expenses', refund.id, { original_amount: -2 })).toEqual(
      fail('Refund follows its original'),
    );
    expect(services.transactionLinks.split('expenses', typed.id, { original_amount: 5 })).toEqual(
      fail('Record has no transaction'),
    );
    expect(
      services.transactionLinks.split('commissions' as 'taxes', commission.id, { original_amount: 5, type: 'banking' }),
    ).toEqual(fail('Record cannot be split'));
    expect(services.expenses.get(refund.id)).toMatchObject({ original_amount: -12 });
    const splittable = (description: string) =>
      unwrap(services.transactionLinks.records(tx(description))).records.map((record) => record.splittable);
    expect([splittable('Groceries'), splittable('Money back'), splittable('Purchase')]).toEqual([
      [true],
      [false],
      [false],
    ]);
  });

  it('the date, the currency, and the account of the part follow the transaction', () => {
    const { services, food, main, black, link } = linksSetup();
    const { id } = link('Groceries', 'expenses', { original_amount: 45, category_id: food.id });

    const part = unwrap(
      services.transactionLinks.split('expenses', id, {
        original_amount: 15,
        category_id: food.id,
        date: '2026-02-01',
        original_currency: 'USD',
        account_id: main.id,
      }),
    );

    expect(services.expenses.get(part.id)).toMatchObject({
      date: '2026-03-10',
      original_currency: 'EUR',
      account_id: black.id,
    });
  });

  it('a refusal of the table for the part writes neither the part nor the new amount', () => {
    const { services, tx, link } = linksSetup();
    const tax = link('Salary', 'taxes', { original_amount: 800, type: 'tax' });

    const result = services.transactionLinks.split('taxes', tax.id, { original_amount: 100, type: 'bogus' });

    expect(result.ok).toBe(false);
    expect(!result.ok && result.issues.map((issue) => issue.field)).toEqual(['type']);
    expect(services.taxes.get(tax.id)).toMatchObject({ original_amount: 800 });
    expect(unwrap(services.transactionLinks.records(tx('Salary'))).records).toHaveLength(1);
  });
});
