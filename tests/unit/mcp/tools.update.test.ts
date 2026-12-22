import { describe, expect, it } from 'vitest';
import { unwrap } from '../helpers';
import { dataOf, messageOf, setupTools } from './helpers';

function setup(access: Parameters<typeof setupTools>[0] = { records: 'write' }) {
  const base = setupTools(access);
  const { services } = base;
  const food = unwrap(services.categories.create({ name: 'Food' }));
  const travel = unwrap(services.categories.create({ name: 'Travel' }));
  const salary = unwrap(services.incomeCategories.create({ name: 'Salary' }));
  const interest = unwrap(services.incomeCategories.create({ name: 'Interest' }));
  const expense = (values: Record<string, unknown> = {}) =>
    unwrap(
      services.expenses.create({
        date: '2026-03-01',
        original_amount: 10,
        original_currency: 'EUR',
        category_id: food.id,
        mandatory: false,
        regular: false,
        subscription: false,
        ...values,
      }),
    );
  const income = (values: Record<string, unknown> = {}) =>
    unwrap(
      services.incomes.create({
        date: '2026-03-01',
        original_amount: 100,
        original_currency: 'EUR',
        category_id: salary.id,
        passive: false,
        ...values,
      }),
    );
  const update = (args: Record<string, unknown>) => base.tools.call('update_records', args);
  return { ...base, food, travel, salary, interest, expense, income, update };
}

describe('McpTools: update_records', () => {
  it('sets the same category and flags on all the given expenses, found by the ids of read_table', async () => {
    const { tools, services, written, travel, expense, update } = setup();
    const other = expense({ original_amount: 1 });
    expense({ original_amount: 2 });
    expense({ original_amount: 3 });
    const { rows } = (await dataOf(tools.call('read_table', { table: 'expenses' }))) as { rows: { id: number }[] };
    const ids = rows.map((row) => row.id).filter((id) => id !== other.id);

    const answer = await dataOf(
      update({ table: 'expenses', ids, category: ' travel ', mandatory: true, regular: true, subscription: true }),
    );

    expect(answer).toEqual({ table: 'expenses', updated: 2 });
    for (const id of ids)
      expect(services.expenses.get(id)).toMatchObject({
        category_id: travel.id,
        mandatory: true,
        regular: true,
        subscription: true,
      });
    expect(services.expenses.get(other.id)).toEqual(other);
    expect(written).toEqual([1]);
  });

  it('sets the category and passive of incomes', async () => {
    const { services, interest, income, update } = setup();
    const { id } = income();

    expect(await dataOf(update({ table: 'incomes', ids: [id, id], category: 'Interest', passive: true }))).toEqual({
      table: 'incomes',
      updated: 1,
    });
    expect(services.incomes.get(id)).toMatchObject({ category_id: interest.id, passive: true });
  });

  it('leaves the values not given, and a false flag is a value', async () => {
    const { services, food, expense, update } = setup();
    const { id } = expense({ mandatory: true, regular: true });

    await dataOf(update({ table: 'expenses', ids: [id], mandatory: false }));

    expect(services.expenses.get(id)).toMatchObject({ category_id: food.id, mandatory: false, regular: true });
  });

  it.each([
    'account_id',
    'date',
    'original_amount',
    'amount',
    'original_currency',
    'currency',
    'description',
    'filter',
  ])('refuses %s and changes nothing', async (field) => {
    const { services, written, expense, update } = setup();
    const before = expense();

    expect(await messageOf(update({ table: 'expenses', ids: [before.id], mandatory: true, [field]: 'x' }))).toBe(
      `arguments: Not accepted: ${field}. This tool takes only table, ids, category, mandatory, regular, subscription, passive`,
    );
    expect(services.expenses.get(before.id)).toEqual(before);
    expect(written).toEqual([]);
  });

  it('refuses a field of the other table and a call with no value', async () => {
    const { services, expense, income, update } = setup();
    const spent = expense();
    const earned = income();

    expect(await messageOf(update({ table: 'expenses', ids: [spent.id], mandatory: true, passive: true }))).toBe(
      'expenses has no passive. Fields: category, mandatory, regular, subscription',
    );
    expect(await messageOf(update({ table: 'incomes', ids: [earned.id], regular: true }))).toBe(
      'incomes has no regular. Fields: category, passive',
    );
    expect(await messageOf(update({ table: 'incomes', ids: [earned.id] }))).toBe(
      'Give at least one value. Fields: category, passive',
    );
    expect(services.expenses.get(spent.id)).toEqual(spent);
    expect(services.incomes.get(earned.id)).toEqual(earned);
  });

  it('refuses an unknown category, and a category of the other table, and creates none', async () => {
    const { services, expense, income, update } = setup();
    const spent = expense();
    const earned = income();
    const categories = services.categories.list().total;

    expect(await messageOf(update({ table: 'expenses', ids: [spent.id], category: 'Salary' }))).toBe(
      'Category "Salary" is not found',
    );
    expect(await messageOf(update({ table: 'incomes', ids: [earned.id], category: 'Food' }))).toBe(
      'Income category "Food" is not found',
    );
    expect(services.expenses.get(spent.id)).toEqual(spent);
    expect(services.categories.list().total).toBe(categories);
  });

  it('refuses unknown ids and changes none of the others', async () => {
    const { services, written, expense, update } = setup();
    const before = expense();

    expect(await messageOf(update({ table: 'expenses', ids: [before.id, 998, 999], mandatory: true }))).toBe(
      'expenses has no rows with ids 998, 999. Nothing was changed',
    );
    expect(services.expenses.get(before.id)).toEqual(before);
    expect(written).toEqual([]);
  });

  it('takes from 1 to 100 ids', async () => {
    const { update } = setup();
    const ids = Array.from({ length: 101 }, (_, index) => index + 1);

    expect(await messageOf(update({ table: 'expenses', ids, mandatory: true }))).toMatch(/^ids: /);
    expect(await messageOf(update({ table: 'expenses', ids: [], mandatory: true }))).toMatch(/^ids: /);
  });

  it('a linked refund keeps the values of its original, and the answer says how many', async () => {
    const { services, travel, food, written, expense, update } = setup();
    const bought = expense({ original_amount: 50 });
    const back = expense({ original_amount: -50, refund_of_id: bought.id });
    const single = expense({ original_amount: 5 });

    expect(await dataOf(update({ table: 'expenses', ids: [back.id], category: 'Travel' }))).toMatchObject({
      updated: 0,
      kept: 1,
    });
    expect(written).toEqual([]);
    expect(await dataOf(update({ table: 'expenses', ids: [back.id, single.id], category: 'Travel' }))).toEqual({
      table: 'expenses',
      updated: 1,
      kept: 1,
      note: 'kept: linked refunds follow the values of their original. Update the original to change them.',
    });
    expect(services.expenses.get(back.id)?.category_id).toBe(food.id);

    expect(await dataOf(update({ table: 'expenses', ids: [bought.id, back.id], category: 'Travel' }))).toEqual({
      table: 'expenses',
      updated: 2,
    });
    expect(services.expenses.get(back.id)?.category_id).toBe(travel.id);
  });

  it('rows that already have the values are not written, and the pages do not load again', async () => {
    const { services, written, expense, update } = setup();
    const before = expense({ mandatory: true });

    expect(await dataOf(update({ table: 'expenses', ids: [before.id], category: 'Food', mandatory: true }))).toEqual({
      table: 'expenses',
      updated: 0,
      unchanged: 1,
    });
    expect(services.expenses.get(before.id)).toEqual(before);
    expect(written).toEqual([]);
  });

  it('needs Write of Expenses & Incomes, which is Read by default', async () => {
    const { services, expense, update } = setup({});
    const before = expense();

    expect(await messageOf(update({ table: 'expenses', ids: [before.id], mandatory: true }))).toBe(
      'Turned off in HomeCapital: Settings > Claude MCP > Expenses & Incomes needs Write. Ask the user to allow it there.',
    );
    expect(services.expenses.get(before.id)).toEqual(before);
  });
});
