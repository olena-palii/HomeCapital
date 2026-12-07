import { describe, expect, it } from 'vitest';
import { linksSetup, unwrap } from './helpers';

const FOLLOWS = 'Follows the linked transaction';

describe('Rules of a linked record', () => {
  it('an update of the date, currency, or account of a linked expense fails on that field', () => {
    const { services, main, food, link } = linksSetup();
    const { id } = link('Groceries', 'expenses', { original_amount: 45, category_id: food.id });

    expect(services.expenses.update(id, { date: '2026-03-11' })).toEqual({
      ok: false,
      issues: [{ field: 'date', message: FOLLOWS }],
    });
    expect(services.expenses.update(id, { original_currency: 'USD', account_id: main.id })).toEqual({
      ok: false,
      issues: [
        { field: 'original_currency', message: FOLLOWS },
        { field: 'account_id', message: FOLLOWS },
      ],
    });
  });

  it('the amount of a linked expense is updated', () => {
    const { services, food, link } = linksSetup();
    const { id } = link('Groceries', 'expenses', { original_amount: 45, category_id: food.id });

    expect(unwrap(services.expenses.update(id, { original_amount: 40 }))).toMatchObject({ original_amount: 40 });
  });

  it('a changed amount of a linked record makes its transaction pending, and approved when the records add up again', () => {
    const { services, food, tx, statusOf, link } = linksSetup();
    const { id } = link('Groceries', 'expenses', { original_amount: 45, category_id: food.id });
    expect(statusOf(tx('Groceries'))).toBe('approved');

    unwrap(services.expenses.update(id, { original_amount: 40 }));
    expect(statusOf(tx('Groceries'))).toBe('pending');
    expect(unwrap(services.transactionLinks.defaults(tx('Groceries'), 'expenses')).original_amount).toBe(5);

    unwrap(services.expenses.update(id, { original_amount: 45 }));
    expect(statusOf(tx('Groceries'))).toBe('approved');
  });

  it('every other value of a linked record is updated', () => {
    const { services, food, black, link } = linksSetup();
    const rent = unwrap(services.categories.create({ name: 'Rent' }));
    const { id } = link('Groceries', 'expenses', { original_amount: 45, category_id: food.id });

    // The locked values sent as they are stored change nothing and are taken.
    const updated = unwrap(
      services.expenses.update(id, {
        date: '2026-03-10',
        original_amount: 45,
        original_currency: 'EUR',
        account_id: black.id,
        category_id: rent.id,
        description: 'Weekly',
        mandatory: true,
      }),
    );

    expect(updated).toMatchObject({
      category_id: rent.id,
      description: 'Weekly',
      mandatory: true,
      original_amount: 45,
    });
  });

  it('a batch update skips the locked fields of linked records and answers how many', () => {
    const { services, food, black, main, link } = linksSetup();
    const linked = link('Groceries', 'expenses', { original_amount: 45, category_id: food.id });
    const typed = unwrap(
      services.expenses.create({
        date: '2026-03-10',
        original_amount: 5,
        original_currency: 'EUR',
        category_id: food.id,
      }),
    );

    expect(services.expenses.batchUpdate([linked.id, typed.id], { account_id: main.id, description: 'Moved' })).toEqual(
      { ok: true, data: { updated: 2, locked: 1 } },
    );
    expect(services.expenses.get(linked.id)).toMatchObject({ account_id: black.id, description: 'Moved' });
    expect(services.expenses.get(typed.id)).toMatchObject({ account_id: main.id, description: 'Moved' });
  });

  it('a batch update skips the amount of linked records', () => {
    const { services, food, link } = linksSetup();
    const linked = link('Groceries', 'expenses', { original_amount: 45, category_id: food.id });

    expect(services.expenses.batchUpdate([linked.id], { original_amount: 7, description: 'Weekly' })).toEqual({
      ok: true,
      data: { updated: 1, locked: 1 },
    });
    expect(services.expenses.get(linked.id)).toMatchObject({ original_amount: 45 });
  });

  it('a side of a transfer is locked alone: the other side changes', () => {
    const { services, black, main, link } = linksSetup();
    const savings = unwrap(services.accounts.create({ institution_id: main.institution_id, name: 'Savings' }));
    const { id } = link('To savings', 'transfers', {
      sent_amount: 300,
      to_account_id: main.id,
      received_date: '2026-03-10',
      received_amount: 300,
      received_currency: 'EUR',
    });

    expect(services.transfers.update(id, { sent_date: '2026-03-11' })).toEqual({
      ok: false,
      issues: [{ field: 'sent_date', message: FOLLOWS }],
    });
    // Its own amount changes, as the amount of any linked record.
    expect(unwrap(services.transfers.update(id, { sent_amount: 310 }))).toMatchObject({ sent_amount: 310 });
    expect(
      unwrap(services.transfers.update(id, { received_date: '2026-03-12', to_account_id: savings.id })),
    ).toMatchObject({
      received_date: '2026-03-12',
      to_account_id: savings.id,
    });
    expect(
      unwrap(services.transfers.batchUpdate([id], { from_account_id: savings.id, to_account_id: main.id })),
    ).toEqual({
      updated: 1,
      rejected: 0,
      locked: 1,
    });
    expect(services.transfers.get(id)).toMatchObject({ from_account_id: black.id, to_account_id: main.id });
  });

  it('a batch update of only the locked account of a linked side updates no transfer and counts it locked', () => {
    const { services, black, main, link } = linksSetup();
    const savings = unwrap(services.accounts.create({ institution_id: main.institution_id, name: 'Savings' }));
    const { id } = link('To savings', 'transfers', {
      sent_amount: 300,
      to_account_id: main.id,
      received_date: '2026-03-10',
      received_amount: 300,
      received_currency: 'EUR',
    });
    const before = services.transfers.get(id);

    expect(unwrap(services.transfers.batchUpdate([id], { from_account_id: savings.id }))).toEqual({
      updated: 0,
      rejected: 0,
      locked: 1,
    });
    expect(services.transfers.get(id)).toEqual(before);
    expect(before).toMatchObject({ from_account_id: black.id });
  });

  it('a linked refund takes the mirrored values of its original and keeps the locked ones of its transaction', () => {
    const { services, food, black, link } = linksSetup();
    const original = unwrap(
      services.expenses.create({
        date: '2026-03-01',
        original_amount: 50,
        original_currency: 'EUR',
        category_id: food.id,
        account_id: black.id,
        mandatory: true,
      }),
    );

    const { id } = link('Money back', 'expenses', { original_amount: -12, refund_of_id: original.id });

    expect(services.expenses.get(id)).toMatchObject({
      refund_of_id: original.id,
      category_id: food.id,
      mandatory: true,
      date: '2026-03-10',
      original_amount: -12,
      account_id: black.id,
    });
  });
});
