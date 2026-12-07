import { describe, expect, it } from 'vitest';
import { HEADER, importInto, row } from '../transactions/helpers';
import { linksSetup, unwrap } from './helpers';

type Setup = ReturnType<typeof linksSetup>;

/** Imports the card payment TX-9 of Black: by default -50 EUR on 2026-03-10; answers the statement import. */
function payment({ services, mono, black }: Setup, values: Partial<Record<string, string>> = {}) {
  return importInto(services, mono.id, black.id, [
    HEADER,
    row({ bank_description: 'Card', original_amount: '-50', bank_transaction_id: 'TX-9', ...values }),
  ]).statement_import_id as number;
}

/** Imports the buy TR-1 of 7.3 ACME on Gold of IBKR: by default -1000 USD on 2026-03-10; answers the statement import. */
function buy({ services, ibkr, gold }: Setup, values: Partial<Record<string, string>> = {}) {
  const cells: Record<string, string> = {
    date: '2026-03-10',
    original_amount: '-1000',
    original_currency: 'USD',
    bank_description: 'Buy ACME',
    bank_transaction_id: 'TR-1',
    bank_asset: 'ACME',
    bank_quantity: '7.3',
    ...values,
  };
  const header = Object.keys(cells);
  return importInto(services, ibkr.id, gold.id, [header, header.map((key) => cells[key])])
    .statement_import_id as number;
}

/** Links the buy TR-1 as an investment of 7.3 ACME for 1000 USD. */
function linkBuy(setup: Setup) {
  buy(setup);
  return setup.link('Buy ACME', 'investments', { stock: 'ACME', quantity: 7.3, original_amount: 1000 });
}

describe('Trades follow their transaction', () => {
  it('a later import that changes the date of a transaction changes the date of its investment', () => {
    const setup = linksSetup();
    const investment = linkBuy(setup);

    buy(setup, { date: '2026-03-12' });

    expect(setup.services.investments.get(investment.id)).toMatchObject({ date: '2026-03-12', original_amount: 1000 });
  });

  it('the only investment of an approved transaction takes its new amount, and its price follows', () => {
    const setup = linksSetup();
    const investment = linkBuy(setup);

    buy(setup, { original_amount: '-730' });

    expect(setup.services.investments.get(investment.id)).toMatchObject({ original_amount: 730, price: 100 });
    expect(setup.statusOf(setup.tx('Buy ACME'))).toBe('approved');
  });

  it('a transaction moved to an account of another broker gives its investment that broker', () => {
    const setup = linksSetup();
    const { services, tx } = setup;
    const investment = linkBuy(setup);
    const freedom = unwrap(services.institutions.create({ name: 'Freedom', kind: 'broker', code: 'FF' }));
    const silver = unwrap(services.accounts.create({ institution_id: freedom.id, name: 'Silver', currency: 'USD' }));

    services.transactions.revert(new Map([[tx('Buy ACME'), { account_id: silver.id }]]));

    expect(services.investments.get(investment.id)).toMatchObject({ broker_id: freedom.id, operation: 'buy' });
  });

  it('a transaction whose amount changed its sign leaves the investment as it is, and is pending', () => {
    const setup = linksSetup();
    const investment = linkBuy(setup);

    buy(setup, { original_amount: '730', date: '2026-03-11' });

    expect(setup.services.investments.get(investment.id)).toMatchObject({
      date: '2026-03-11',
      operation: 'buy',
      original_amount: 1000,
    });
    expect(setup.statusOf(setup.tx('Buy ACME'))).toBe('pending');
  });

  it('deleting a transaction deletes its investments and crypto investments, and relations count them', () => {
    const setup = linksSetup();
    const { services, tx, link } = setup;
    const investment = linkBuy(setup);
    const kraken = unwrap(services.institutions.create({ name: 'Kraken', kind: 'exchange' }));
    const spot = unwrap(services.accounts.create({ institution_id: kraken.id, name: 'Spot', currency: 'EUR' }));
    importInto(services, kraken.id, spot.id, [HEADER, row({ bank_description: 'Buy BTC', original_amount: '-100' })]);
    const crypto = link('Buy BTC', 'crypto_investments', { asset: 'BTC', quantity: 0.001, original_amount: 100 });
    const ids = [tx('Buy ACME'), tx('Buy BTC')];
    expect(services.transactions.relations(ids)).toEqual(
      expect.arrayContaining([
        { table: 'crypto_investments', count: 1, currencies: [] },
        { table: 'investments', count: 1, currencies: [] },
      ]),
    );

    expect(unwrap(services.transactions.batchDelete(ids))).toMatchObject({ deleted: 2, failed: 0 });

    expect(services.investments.get(investment.id)).toBeNull();
    expect(services.cryptoInvestments.get(crypto.id)).toBeNull();
  });
});

describe('Records follow their transaction', () => {
  it('a later import that changes the date of a transaction changes the date of its records', () => {
    const setup = linksSetup();
    const { services, food, link } = setup;
    payment(setup);
    const expense = link('Card', 'expenses', { original_amount: 50, category_id: food.id });

    payment(setup, { date: '2026-03-12' });

    expect(services.expenses.get(expense.id)).toMatchObject({ date: '2026-03-12', original_amount: 50 });
  });

  it('the record of a transaction whose date moved with the zone takes the new date', () => {
    const setup = linksSetup();
    const { services, food, link } = setup;
    payment(setup, { date: '2026-03-10 00:30' });
    const expense = link('Card', 'expenses', { original_amount: 50, category_id: food.id });

    const { mono, black } = setup;
    importInto(
      services,
      mono.id,
      black.id,
      [
        HEADER,
        row({
          date: '2026-03-10 00:30',
          bank_description: 'Card',
          original_amount: '-50',
          bank_transaction_id: 'TX-9',
        }),
      ],
      { time_zone: 'Europe/Prague' },
    );

    expect(services.expenses.get(expense.id)).toMatchObject({ date: '2026-03-09', original_amount: 50 });
  });

  it('the only record of an approved transaction takes its new amount', () => {
    const setup = linksSetup();
    const { services, tx, statusOf, link } = setup;
    payment(setup);
    const transfer = link('Card', 'transfers', { sent_amount: 50 });

    payment(setup, { original_amount: '-55' });

    expect(services.transfers.get(transfer.id)).toMatchObject({ sent_amount: 55 });
    expect(statusOf(tx('Card'))).toBe('approved');
  });

  it('several records keep their amounts, and the transaction is pending', () => {
    const setup = linksSetup();
    const { services, food, tx, statusOf, link } = setup;
    payment(setup);
    const expense = link('Card', 'expenses', { original_amount: 45, category_id: food.id });
    const commission = link('Card', 'commissions', { original_amount: 5 });

    payment(setup, { original_amount: '-55', date: '2026-03-11' });

    expect(services.expenses.get(expense.id)).toMatchObject({ original_amount: 45, date: '2026-03-11' });
    expect(services.commissions.get(commission.id)).toMatchObject({ original_amount: 5, date: '2026-03-11' });
    expect(statusOf(tx('Card'))).toBe('pending');
  });

  it('the undo of the import that changed a transaction gives its records the values of before', () => {
    const setup = linksSetup();
    const { services, food, link } = setup;
    payment(setup);
    const expense = link('Card', 'expenses', { original_amount: 50, category_id: food.id });
    const change = payment(setup, { original_amount: '-55', date: '2026-03-12' });
    expect(services.expenses.get(expense.id)).toMatchObject({ original_amount: 55, date: '2026-03-12' });

    unwrap(services.statementImports.batchDelete([change]));

    expect(services.expenses.get(expense.id)).toMatchObject({ original_amount: 50, date: '2026-03-10' });
  });

  it('deleting a transaction deletes its records of every table', () => {
    const { services, food, salary, tx, link } = linksSetup();
    const income = link('Salary', 'incomes', { original_amount: 1000, category_id: salary.id });
    const tax = link('Salary', 'taxes', { original_amount: 150, withheld: true });
    const expense = link('Groceries', 'expenses', { original_amount: 45, category_id: food.id });
    const dividend = link('Dividend', 'dividends', { original_amount: 30, stock: 'AAPL' });

    const result = unwrap(services.transactions.batchDelete([tx('Salary'), tx('Groceries'), tx('Dividend')]));

    expect(result).toMatchObject({ deleted: 3, failed: 0 });
    expect([
      services.incomes.get(income.id),
      services.taxes.get(tax.id),
      services.expenses.get(expense.id),
      services.dividends.get(dividend.id),
    ]).toEqual([null, null, null, null]);
    expect(services.transactions.list({ size: 100 }).total).toBe(4);
  });

  it('of a transfer with two sides only the linked side goes, and a transfer with that side alone is deleted', () => {
    const { services, main, tx, link } = linksSetup();
    const both = link('To savings', 'transfers', {
      sent_amount: 300,
      to_account_id: main.id,
      received_date: '2026-03-10',
      received_amount: 300,
      received_currency: 'EUR',
    });
    const alone = link('Money back', 'transfers', { received_amount: 12 });

    unwrap(services.transactions.batchDelete([tx('To savings'), tx('Money back')]));

    expect(services.transfers.get(both.id)).toMatchObject({
      outgoing_id: null,
      to_account_id: main.id,
      received_amount: 300,
    });
    expect(services.transfers.get(alone.id)).toBeNull();
  });

  it('a fee that pointed at a deleted record stays, linked to nothing', () => {
    const { services, salary, tx, link } = linksSetup();
    const income = link('Salary', 'incomes', { original_amount: 1000, category_id: salary.id });
    const fee = unwrap(
      services.taxes.create({
        date: '2026-03-10',
        original_amount: 200,
        original_currency: 'EUR',
        withheld: true,
        income_id: income.id,
      }),
    );

    unwrap(services.transactions.delete(tx('Salary')));

    expect(services.taxes.get(fee.id)).toMatchObject({ income_id: null, original_amount: 200 });
  });
});
