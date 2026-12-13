import { describe, expect, it } from 'vitest';
import { CASH_INSTITUTION_ID } from '@services';
import { addAccount } from '../balances/helpers';
import { builtInSetup, unwrap } from '../proposals/helpers';

type Setup = ReturnType<typeof builtInSetup>;

/** Makes a record of a table of the whole amount of a transaction with these values. */
function recordOf(
  { services }: Setup,
  id: number,
  table: Parameters<Setup['services']['transactionLinks']['create']>[1],
  values = {},
) {
  const defaults = unwrap(services.transactionLinks.defaults(id, table));
  return unwrap(services.transactionLinks.create(id, table, { ...defaults, ...values }));
}

/** `-500.00 EUR Out` of Black on 3 Mar, and `+500.00 EUR In` of Card of Privat on 4 Mar. */
function transferOf(setup: Setup, values: Record<string, string | number> = {}) {
  setup.file(setup.mono, [{ bank_description: 'Out', original_amount: -500 }]);
  setup.file(setup.privat, [
    { bank_description: 'In', original_amount: 500, date: '2026-03-04', account_number: '11112222', ...values },
  ]);
}

/** Everything stored of the transfers, the expenses, the commissions, and the taxes. */
function written({ services }: Setup) {
  return [
    services.transfers.list({ size: 100 }).total,
    services.expenses.list({ size: 100 }).total,
    services.commissions.list({ size: 100 }).total,
    services.taxes.list({ size: 100 }).total,
  ];
}

describe('TransactionLinkService.createLinked', () => {
  it('createLinked of a transfer makes one transfer with the two sides of the two transactions, and both are Approved', () => {
    const setup = builtInSetup();
    const { services, tx, black, card } = setup;
    transferOf(setup);

    expect(unwrap(services.transactionLinks.createLinked(tx('Out'), 'transfer', tx('In')))).toEqual({
      status: 'approved',
    });

    expect(services.transfers.list({ size: 10 }).items).toMatchObject([
      { type: 'transfer', from_account_id: black.id, sent_amount: 500, to_account_id: card.id, received_amount: 500 },
    ]);
    expect(services.transactions.list({ id: [tx('Out'), tx('In')] }).items.map((row) => row.status)).toEqual([
      'approved',
      'approved',
    ]);
  });

  it('the type of the transfer follows the rule of Merge: an fx of two currencies, on two accounts or on one, an atm with an account of Cash', () => {
    const two = builtInSetup();
    transferOf(two, { original_amount: 2480, original_currency: 'CZK' });
    unwrap(two.services.transactionLinks.createLinked(two.tx('Out'), 'transfer', two.tx('In')));
    expect(two.services.transfers.list({ size: 10 }).items[0].type).toBe('fx');

    const one = builtInSetup();
    one.file(one.mono, [
      { bank_description: 'Out', original_amount: -100, account_number: '26205678' },
      { bank_description: 'In', original_amount: 2480, original_currency: 'CZK', account_number: '26205678' },
    ]);
    unwrap(one.services.transactionLinks.createLinked(one.tx('In'), 'transfer', one.tx('Out')));
    expect(one.services.transfers.list({ size: 10 }).items[0].type).toBe('fx');

    const atm = builtInSetup();
    const wallet = addAccount(atm.services, { institution_id: CASH_INSTITUTION_ID, name: 'Wallet', currency: 'EUR' });
    atm.file(atm.mono, [{ bank_description: 'Out', original_amount: -500 }]);
    unwrap(
      atm.services.transactions.importStatement(
        [
          {
            name: 'Cash',
            rows: [
              ['date', 'original_amount', 'original_currency', 'bank_description'],
              ['2026-03-03', '500', 'EUR', 'In'],
            ],
            columns: {
              date: 'date',
              original_amount: 'original_amount',
              original_currency: 'original_currency',
              bank_description: 'bank_description',
            },
          },
        ],
        { institution_id: CASH_INSTITUTION_ID, account_id: wallet.id, file_name: 'cash.csv' },
      ),
    );
    unwrap(atm.services.transactionLinks.createLinked(atm.tx('Out'), 'transfer', atm.tx('In')));
    expect(atm.services.transfers.list({ size: 10 }).items[0].type).toBe('atm');
  });

  it('createLinked of a transfer whose target is a transfer of one side merges into it', () => {
    const setup = builtInSetup();
    const { services, tx } = setup;
    transferOf(setup);
    recordOf(setup, tx('In'), 'transfers', { type: 'transfer' });

    expect(unwrap(services.transactionLinks.createLinked(tx('Out'), 'transfer', tx('In')))).toEqual({
      status: 'approved',
    });

    expect(services.transfers.list({ size: 10 }).total).toBe(1);
  });

  it('createLinked of a transfer whose money in is dated 1 day before the money out makes the transfer', () => {
    const setup = builtInSetup();
    const { services, tx } = setup;
    setup.file(setup.mono, [{ bank_description: 'Out', original_amount: -500, time: '00:30:00' }]);
    setup.file(setup.privat, [
      { bank_description: 'In', original_amount: 500, date: '2026-03-02', account_number: '11112222' },
    ]);

    expect(unwrap(services.transactionLinks.createLinked(tx('Out'), 'transfer', tx('In')))).toEqual({
      status: 'approved',
    });
    expect(services.transfers.list({ size: 10 }).items).toMatchObject([
      { sent_date: '2026-03-03', received_date: '2026-03-02' },
    ]);
  });

  it('createLinked of a refund makes an expense below zero linked to the expense of the target, with its category and flags', () => {
    const setup = builtInSetup();
    const { services, tx, groceries } = setup;
    setup.file(setup.privat, [
      {
        bank_description: 'SILPO',
        original_amount: -45,
        original_currency: 'UAH',
        date: '2026-03-02',
        account_number: '11112222',
      },
      {
        bank_description: 'SILPO back',
        original_amount: 12,
        original_currency: 'UAH',
        date: '2026-03-10',
        account_number: '11112222',
      },
    ]);
    const expense = recordOf(setup, tx('SILPO'), 'expenses', { category_id: groceries.id, subscription: true });

    expect(unwrap(services.transactionLinks.createLinked(tx('SILPO back'), 'refund', tx('SILPO')))).toEqual({
      status: 'approved',
    });

    const refund = services.expenses.list({ size: 10 }).items.find((row) => row.id !== expense.id);
    expect(refund).toMatchObject({
      original_amount: -12,
      category_id: groceries.id,
      subscription: true,
      refund_of_id: expense.id,
      transaction_id: tx('SILPO back'),
    });
  });

  it('createLinked of a commission makes a withholding commission linked to the record of the target', () => {
    const setup = builtInSetup();
    const { services, tx } = setup;
    setup.file(setup.xtb, [
      {
        bank_description: 'Trade',
        original_amount: -1000,
        original_currency: 'USD',
        date: '2026-03-07',
        account_number: '33334444',
      },
      {
        bank_description: 'Fee',
        original_amount: -2,
        original_currency: 'USD',
        date: '2026-03-07',
        account_number: '33334444',
      },
    ]);
    const transfer = recordOf(setup, tx('Trade'), 'transfers', { type: 'transfer' });

    expect(unwrap(services.transactionLinks.createLinked(tx('Fee'), 'commission', tx('Trade')))).toEqual({
      status: 'approved',
    });

    expect(services.commissions.list({ size: 10 }).items).toMatchObject([
      {
        original_amount: 2,
        withheld: true,
        transfer_id: transfer.id,
        transaction_id: tx('Fee'),
      },
    ]);
  });

  it('createLinked of a tax makes a withholding tax linked to the dividend or the income of the target', () => {
    const setup = builtInSetup();
    const { services, tx, salary } = setup;
    setup.file(setup.xtb, [
      {
        bank_description: 'Income',
        original_amount: 10,
        original_currency: 'USD',
        date: '2026-03-08',
        bank_asset: 'AAPL',
        account_number: '33334444',
      },
      {
        bank_description: 'Tax',
        original_amount: -1.5,
        original_currency: 'USD',
        date: '2026-03-08',
        bank_asset: 'AAPL',
        account_number: '33334444',
      },
    ]);
    const income = recordOf(setup, tx('Income'), 'incomes', { category_id: salary.id });

    expect(unwrap(services.transactionLinks.createLinked(tx('Tax'), 'tax', tx('Income')))).toEqual({
      status: 'approved',
    });

    expect(services.taxes.list({ size: 10 }).items).toMatchObject([
      {
        original_amount: 1.5,
        withheld: true,
        income_id: income.id,
        transaction_id: tx('Tax'),
      },
    ]);
  });

  it('createLinked of a commission with values writes their type, and of a tax their type and their base, withholding', () => {
    const setup = builtInSetup();
    const { services, tx, salary } = setup;
    setup.file(setup.xtb, [
      {
        bank_description: 'Income',
        original_amount: 1000,
        original_currency: 'USD',
        date: '2026-03-08',
        bank_asset: 'AAPL',
        account_number: '33334444',
      },
      {
        bank_description: 'Fee',
        original_amount: -2,
        original_currency: 'USD',
        date: '2026-03-08',
        account_number: '33334444',
      },
      {
        bank_description: 'Tax',
        original_amount: -1.5,
        original_currency: 'USD',
        date: '2026-03-08',
        bank_asset: 'AAPL',
        account_number: '33334444',
      },
    ]);
    recordOf(setup, tx('Income'), 'incomes', { category_id: salary.id });

    unwrap(services.transactionLinks.createLinked(tx('Fee'), 'commission', tx('Income'), { type: 'broker' }));
    unwrap(services.transactionLinks.createLinked(tx('Tax'), 'tax', tx('Income'), { type: 'tax', base: 'incomes' }));

    expect(services.commissions.list({ size: 10 }).items).toMatchObject([{ type: 'broker', withheld: true }]);
    expect(services.taxes.list({ size: 10 }).items).toMatchObject([{ type: 'tax', base: 'incomes', withheld: true }]);
  });

  it('createLinked of a refund, a commission, or a tax with a pending target, or one that does not fit, fails and writes nothing', () => {
    const setup = builtInSetup();
    const { services, tx, groceries } = setup;
    setup.file(setup.xtb, [
      {
        bank_description: 'Trade',
        original_amount: -1000,
        original_currency: 'USD',
        date: '2026-03-07',
        account_number: '33334444',
      },
      {
        bank_description: 'Fee',
        original_amount: -2,
        original_currency: 'USD',
        date: '2026-03-07',
        account_number: '33334444',
      },
      {
        bank_description: 'Back',
        original_amount: 2,
        original_currency: 'USD',
        date: '2026-03-08',
        account_number: '33334444',
      },
    ]);

    expect(services.transactionLinks.createLinked(tx('Fee'), 'commission', tx('Trade'))).toEqual({
      ok: false,
      issues: [{ message: 'Approve the operation first' }],
    });
    expect(services.transactionLinks.createLinked(tx('Back'), 'refund', tx('Trade'))).toEqual({
      ok: false,
      issues: [{ message: 'Approve the operation first' }],
    });
    recordOf(setup, tx('Trade'), 'expenses', { category_id: groceries.id });
    expect(services.transactionLinks.createLinked(tx('Fee'), 'commission', tx('Trade'))).toEqual({
      ok: false,
      issues: [{ message: 'The other transaction does not fit' }],
    });
    expect(services.transactionLinks.createLinked(tx('Fee'), 'tax', tx('Trade'))).toEqual({
      ok: false,
      issues: [{ message: 'The other transaction does not fit' }],
    });
    expect(written(setup)).toEqual([0, 1, 0, 0]);
  });

  it('a refusal of a table, of Merge, or of a link is answered as it is and leaves nothing written', () => {
    const setup = builtInSetup();
    const { services, tx } = setup;
    setup.file(setup.mono, [{ bank_description: 'Out', original_amount: -500 }]);
    setup.file(setup.privat, [
      { bank_description: 'Early', original_amount: 500, date: '2026-03-01', account_number: '11112222' },
    ]);

    expect(services.transactionLinks.createLinked(tx('Out'), 'transfer', tx('Early'))).toEqual({
      ok: false,
      issues: [{ field: 'received_date', message: 'Received date cannot be more than 1 day before the sent date' }],
    });
    expect(written(setup)).toEqual([0, 0, 0, 0]);
    expect(services.transactions.list({ id: [tx('Out'), tx('Early')] }).items.map((row) => row.status)).toEqual([
      'pending',
      'pending',
    ]);
  });

  it('a target of a transfer that no longer counts fails with The other transaction is no longer free', () => {
    const setup = builtInSetup();
    const { services, tx, groceries } = setup;
    transferOf(setup);
    recordOf(setup, tx('In'), 'expenses', { category_id: groceries.id });

    expect(services.transactionLinks.createLinked(tx('Out'), 'transfer', tx('In'))).toEqual({
      ok: false,
      issues: [{ message: 'The other transaction is no longer free' }],
    });
    unwrap(services.transactions.ignore([tx('Out')]));
    services.transactions.restore([tx('Out')]);
    expect(written(setup)).toEqual([0, 1, 0, 0]);
  });

  it('a target of a transfer whose other side was typed by hand fails with The other transaction is no longer free', () => {
    const setup = builtInSetup();
    const { services, tx, black } = setup;
    transferOf(setup);
    const transfer = recordOf(setup, tx('In'), 'transfers', { type: 'transfer' });
    unwrap(
      services.transfers.update(transfer.id, {
        from_account_id: black.id,
        sent_date: '2026-03-03',
        sent_amount: 500,
        sent_currency: 'EUR',
      }),
    );

    expect(services.transactionLinks.createLinked(tx('Out'), 'transfer', tx('In'))).toEqual({
      ok: false,
      issues: [{ message: 'The other transaction is no longer free' }],
    });
    expect(written(setup)).toEqual([1, 0, 0, 0]);
  });
});
