import { describe, expect, it } from 'vitest';
import { CASH_INSTITUTION_ID } from '@services/institutions';
import { addAccount, addRate } from '../balances/helpers';
import { builtInSetup, unwrap } from './helpers';

type Setup = ReturnType<typeof builtInSetup>;

/** Makes an expense of Groceries of the whole amount of a transaction. */
function expenseOf({ services, groceries }: Setup, id: number) {
  const defaults = unwrap(services.transactionLinks.defaults(id, 'expenses'));
  unwrap(services.transactionLinks.create(id, 'expenses', { ...defaults, category_id: groceries.id }));
}

/** Makes one side of a transfer of the whole amount of a transaction. */
function sideOf({ services }: Setup, id: number) {
  const defaults = unwrap(services.transactionLinks.defaults(id, 'transfers'));
  unwrap(services.transactionLinks.create(id, 'transfers', { ...defaults, type: 'transfer' }));
}

describe('ProposalService: built-in rules, transfers', () => {
  it('two pending sides of a transfer imported in one file each get the proposal Transfer to and Transfer from the account of the other, Sure', () => {
    const { mono, file, shown } = builtInSetup();

    file(mono, [
      { bank_description: 'Out', original_amount: -500 },
      { bank_description: 'In', original_amount: 500, date: '2026-03-04', account_number: '26205678' },
    ]);

    expect(shown('Out')).toEqual(['Transfer to Monobank Main', 'sure']);
    expect(shown('In')).toEqual(['Transfer from Monobank Black', 'sure']);
  });

  it('a side imported by a later file gives both transactions their proposal', () => {
    const { mono, privat, file, shown } = builtInSetup();
    file(mono, [{ bank_description: 'Out', original_amount: -500 }]);
    expect(shown('Out')).toEqual([null, 'unmatched']);

    file(privat, [{ bank_description: 'In', original_amount: 500, account_number: '11112222' }]);

    expect(shown('Out')).toEqual(['Transfer to Privat Card', 'sure']);
    expect(shown('In')).toEqual(['Transfer from Monobank Black', 'sure']);
  });

  it('a transaction imported later that is an exact target, or an equal transfer of an earlier time, changes the proposal of the stored one', () => {
    const { mono, privat, file, shown, proposalOf, tx } = builtInSetup();
    file(mono, [{ bank_description: 'Out', original_amount: -500, time: '10:00:00' }]);
    file(privat, [{ bank_description: 'Close', original_amount: 495, date: '2026-03-04', account_number: '11112222' }]);
    expect(shown('Out')).toEqual(['Transfer to Privat Card', 'suggestion']);

    file(privat, [{ bank_description: 'Exact', original_amount: 500, date: '2026-03-04', account_number: '11112222' }]);
    expect(shown('Out')).toEqual(['Transfer to Privat Card', 'sure']);
    expect(proposalOf('Out')?.matches.map((match) => match.target?.id)).toEqual([tx('Exact')]);

    file(mono, [{ bank_description: 'Earlier', original_amount: -500, time: '09:00:00' }]);
    expect(proposalOf('Earlier')?.matches.map((match) => match.target?.id)).toEqual([tx('Exact')]);
    expect(proposalOf('Out')?.matches.map((match) => [match.target?.id, match.level])).toEqual([
      [tx('Close'), 'suggestion'],
    ]);
  });

  it('a rate stored after the import gives a close transfer in two currencies its proposal', () => {
    const { services, mono, file, shown } = builtInSetup();
    file(mono, [
      { bank_description: 'Euros', original_amount: -100 },
      { bank_description: 'Crowns', original_amount: 2480, original_currency: 'CZK', account_number: '26205678' },
    ]);
    expect(shown('Euros')).toEqual([null, 'unmatched']);

    addRate(services, '2026-03-03', 'EUR', 'CZK', 25);

    expect(shown('Euros')).toEqual(['Transfer to Monobank Main', 'suggestion']);
    expect(shown('Crowns')).toEqual(['Transfer from Monobank Black', 'suggestion']);
  });

  it('a fee and its operation made by two steps from one row of one file get the proposal by the row', () => {
    const { xtb, file, shown, proposalOf } = builtInSetup();

    file(
      xtb,
      [
        {
          bank_description: 'Shares',
          original_amount: -1000,
          fee: -2,
          fee_note: 'Fee',
          bank_commission_amount: 2,
          original_currency: 'USD',
          date: '2026-03-07',
          account_number: '33334444',
        },
      ],
      [
        { fee: '', fee_note: '' },
        {
          original_amount: '',
          fee: 'original_amount',
          bank_commission_amount: '',
          bank_description: '',
          fee_note: 'bank_description',
        },
      ],
    );

    const fee = proposalOf('Fee');
    expect(shown('Shares')).toEqual([null, 'unmatched']);
    expect(fee).toMatchObject({ label: 'Commission of operation, 7 Mar', level: 'sure' });
    expect(fee?.matches[0].rules[0].lines[0]).toBe('Same row of the statement');
  });

  it('the two legs of an exchange on one account get the proposal of a transfer to that account', () => {
    const { mono, file, shown } = builtInSetup();

    file(mono, [
      {
        bank_description: 'Sell euros',
        original_amount: -100,
        bank_counterparty_amount: 2480,
        bank_counterparty_currency: 'CZK',
        account_number: '26205678',
      },
      { bank_description: 'Buy crowns', original_amount: 2480, original_currency: 'CZK', account_number: '26205678' },
    ]);

    expect(shown('Sell euros')).toEqual(['Transfer to Monobank Main', 'sure']);
    expect(shown('Buy crowns')).toEqual(['Transfer from Monobank Main', 'sure']);
  });

  it('a close transfer is a Suggestion', () => {
    const { mono, privat, file, shown } = builtInSetup();
    file(mono, [{ bank_description: 'Out', original_amount: -500 }]);

    file(privat, [{ bank_description: 'In', original_amount: 500, date: '2026-03-09', account_number: '11112222' }]);

    expect(shown('Out')).toEqual(['Transfer to Privat Card', 'suggestion']);
    expect(shown('In')).toEqual(['Transfer from Monobank Black', 'suggestion']);
  });

  it('while an exact target counts the close ones of the rule do not, and a close one counts once the exact one is ignored or takes another record', () => {
    const setup = builtInSetup();
    const { services, mono, privat, file, proposalOf, tx } = setup;
    file(mono, [{ bank_description: 'Out', original_amount: -500 }]);
    file(privat, [
      { bank_description: 'Exact', original_amount: 500, account_number: '11112222' },
      { bank_description: 'Close', original_amount: 490, account_number: '11112222' },
    ]);
    const targets = () => proposalOf('Out')?.matches.map((match) => match.target?.id);
    expect(targets()).toEqual([tx('Exact')]);

    unwrap(services.transactions.ignore([tx('Exact')]));
    expect(targets()).toEqual([tx('Close')]);

    services.transactions.restore([tx('Exact')]);
    expect(targets()).toEqual([tx('Exact')]);
    expenseOf(setup, tx('Exact'));
    expect(targets()).toEqual([tx('Close')]);
  });

  it('while a target of the same row counts it is the only target of Commission of transaction', () => {
    const { xtb, file, proposalOf, tx } = builtInSetup();
    file(xtb, [
      {
        bank_description: 'Other trade',
        original_amount: -500,
        bank_commission_amount: 2,
        original_currency: 'USD',
        date: '2026-03-07',
        account_number: '33334444',
      },
    ]);
    file(
      xtb,
      [
        {
          bank_description: 'Shares',
          original_amount: -1000,
          fee: -2,
          fee_note: 'Fee',
          bank_commission_amount: 2,
          original_currency: 'USD',
          date: '2026-03-07',
          account_number: '33334444',
        },
      ],
      [
        { fee: '', fee_note: '' },
        {
          original_amount: '',
          fee: 'original_amount',
          bank_commission_amount: '',
          bank_description: '',
          fee_note: 'bank_description',
        },
      ],
    );

    expect(proposalOf('Fee')?.matches.map((match) => match.target?.id)).toEqual([tx('Shares')]);
  });

  it('a target of the same row of Commission of transaction that is uncertain hides a certain target of the same date', () => {
    const setup = builtInSetup();
    const { xtb, file, proposalOf, tx } = setup;
    file(xtb, [
      {
        bank_description: 'Other trade',
        original_amount: -500,
        bank_commission_amount: 2,
        original_currency: 'USD',
        date: '2026-03-07',
        account_number: '33334444',
      },
    ]);
    sideOf(setup, tx('Other trade'));
    file(
      xtb,
      [
        {
          bank_description: 'Shares',
          original_amount: -1000,
          fee: -2,
          fee_note: 'Fee',
          bank_commission_amount: 2,
          original_currency: 'USD',
          date: '2026-03-07',
          account_number: '33334444',
        },
      ],
      [
        { fee: '', fee_note: '' },
        {
          original_amount: '',
          fee: 'original_amount',
          bank_commission_amount: '',
          bank_description: '',
          fee_note: 'bank_description',
        },
      ],
    );

    const fee = proposalOf('Fee');
    expect(fee?.matches.map((match) => match.target?.id)).toEqual([tx('Shares')]);
    expect(fee).toMatchObject({ label: 'Commission of operation, 7 Mar', level: 'sure' });
  });

  it('while a target of the same row counts it is the only target of Tax withheld of income', () => {
    const { xtb, file, proposalOf, tx } = builtInSetup();
    file(xtb, [
      {
        bank_description: 'Other dividend',
        original_amount: 10,
        original_currency: 'USD',
        date: '2026-03-08',
        bank_asset: 'AAPL',
        account_number: '33334444',
      },
    ]);
    file(
      xtb,
      [
        {
          bank_description: 'Dividend',
          original_amount: 10,
          tax: -1.5,
          tax_note: 'Tax',
          original_currency: 'USD',
          date: '2026-03-08',
          bank_asset: 'AAPL',
          account_number: '33334444',
        },
      ],
      [
        { tax: '', tax_note: '' },
        { original_amount: '', tax: 'original_amount', bank_description: '', tax_note: 'bank_description' },
      ],
    );

    const tax = proposalOf('Tax');
    expect(tax?.matches.map((match) => match.target?.id)).toEqual([tx('Dividend')]);
    expect(tax?.matches[0].rules[0].lines[0]).toBe('Same row of the statement');
    expect(tax?.level).toBe('sure');
  });

  it('a transaction with two targets of one rule gets 2 options, a Choice, each match with its target', () => {
    const { mono, privat, file, proposalOf, tx } = builtInSetup();
    file(mono, [{ bank_description: 'Out', original_amount: -200 }]);
    file(privat, [{ bank_description: 'Privat in', original_amount: 200, account_number: '11112222' }]);
    file(mono, [{ bank_description: 'Main in', original_amount: 200, account_number: '26205678' }]);

    const proposal = proposalOf('Out');

    expect(proposal).toMatchObject({ label: '2 options', level: 'choice' });
    expect(proposal?.matches.map((match) => [match.label, match.level, match.target?.id])).toEqual([
      ['Transfer to Privat Card', 'choice', tx('Privat in')],
      ['Transfer to Monobank Main', 'choice', tx('Main in')],
    ]);
  });

  it('the target of a transfer counts while it is pending without records or approved as a transfer of one side, and not when it is ignored, has another record, or is a transfer of two sides', () => {
    const setup = builtInSetup();
    const { services, mono, privat, file, shown, tx } = setup;
    file(mono, [{ bank_description: 'Out', original_amount: -500 }]);
    file(privat, [{ bank_description: 'In', original_amount: 500, account_number: '11112222' }]);
    expect(shown('Out')).toEqual(['Transfer to Privat Card', 'sure']);

    sideOf(setup, tx('In'));
    expect(shown('Out')).toEqual(['Transfer to Privat Card', 'sure']);

    file(mono, [{ bank_description: 'Other', original_amount: -500, account_number: '26205678', date: '2026-03-01' }]);
    const [incoming] = services.transfers.list({ size: 10 }).items;
    sideOf(setup, tx('Other'));
    const outgoing = services.transfers.list({ size: 10 }).items.find((transfer) => transfer.id !== incoming.id);
    unwrap(services.transfers.merge(incoming.id, outgoing?.id ?? 0));
    expect(shown('Out')).toEqual([null, 'unmatched']);

    file(privat, [{ bank_description: 'Ignored', original_amount: 300, account_number: '11112222' }]);
    file(mono, [{ bank_description: 'Out 300', original_amount: -300 }]);
    unwrap(services.transactions.ignore([tx('Ignored')]));
    expect(shown('Out 300')).toEqual([null, 'unmatched']);

    file(privat, [{ bank_description: 'Bought', original_amount: 400, account_number: '11112222' }]);
    file(mono, [{ bank_description: 'Out 400', original_amount: -400 }]);
    expenseOf(setup, tx('Bought'));
    expect(shown('Out 400')).toEqual([null, 'unmatched']);
  });

  it('two payments that both have one received transaction as their exact target each get a Suggestion, and the received one gets 2 options', () => {
    const { mono, privat, file, shown } = builtInSetup();
    file(mono, [
      { bank_description: 'From Black', original_amount: -200 },
      { bank_description: 'From Main', original_amount: -200, account_number: '26205678' },
    ]);
    file(privat, [{ bank_description: 'Received', original_amount: 200, account_number: '11112222' }]);

    expect(shown('From Black')).toEqual(['Transfer to Privat Card', 'suggestion']);
    expect(shown('From Main')).toEqual(['Transfer to Privat Card', 'suggestion']);
    expect(shown('Received')).toEqual(['2 options', 'choice']);
  });

  it('a contested target is Sure again once the other payment is ignored, takes another record, or is merged with another side', () => {
    const setup = builtInSetup();
    const { services, mono, privat, file, shown, tx } = setup;
    file(mono, [
      { bank_description: 'From Black', original_amount: -200 },
      { bank_description: 'From Main', original_amount: -200, account_number: '26205678' },
    ]);
    file(privat, [{ bank_description: 'Received', original_amount: 200, account_number: '11112222' }]);

    unwrap(services.transactions.ignore([tx('From Main')]));
    expect(shown('From Black')).toEqual(['Transfer to Privat Card', 'sure']);

    services.transactions.restore([tx('From Main')]);
    expect(shown('From Black')).toEqual(['Transfer to Privat Card', 'suggestion']);
    expenseOf(setup, tx('From Main'));
    expect(shown('From Black')).toEqual(['Transfer to Privat Card', 'sure']);
  });

  it('equal transfers paired by their place are not contested and stay Sure', () => {
    const { mono, privat, file, shown, proposalOf, tx } = builtInSetup();
    file(mono, [
      { bank_description: 'First', original_amount: -200, time: '09:00:00' },
      { bank_description: 'Second', original_amount: -200, time: '10:00:00' },
    ]);
    file(privat, [
      { bank_description: 'One', original_amount: 200, account_number: '11112222', time: '09:30:00' },
      { bank_description: 'Two', original_amount: 200, account_number: '11112222', time: '10:30:00' },
    ]);

    expect(shown('First')).toEqual(['Transfer to Privat Card', 'sure']);
    expect(shown('Second')).toEqual(['Transfer to Privat Card', 'sure']);
    expect(proposalOf('Second')?.matches[0].target?.id).toBe(tx('Two'));
  });

  it('two payments of two accounts and two equal amounts received each take the one of their time, all four Sure', () => {
    const { mono, privat, file, shown, proposalOf, tx } = builtInSetup();
    file(mono, [
      { bank_description: 'From Black', original_amount: -200, time: '21:41:01' },
      { bank_description: 'From Main', original_amount: -200, time: '21:42:01', account_number: '26205678' },
    ]);
    file(privat, [
      { bank_description: 'First in', original_amount: 200, time: '21:41:01', account_number: '11112222' },
      { bank_description: 'Second in', original_amount: 200, time: '21:42:01', account_number: '11112222' },
    ]);
    const targets = (description: string) => proposalOf(description)?.matches.map((match) => match.target?.id);

    expect(shown('From Black')).toEqual(['Transfer to Privat Card', 'sure']);
    expect(targets('From Black')).toEqual([tx('First in')]);
    expect(shown('From Main')).toEqual(['Transfer to Privat Card', 'sure']);
    expect(targets('From Main')).toEqual([tx('Second in')]);
    expect(shown('First in')).toEqual(['Transfer from Monobank Black', 'sure']);
    expect(shown('Second in')).toEqual(['Transfer from Monobank Main', 'sure']);
  });

  it('of two equal payments the one a second before the money received takes it, and the earlier one gets no proposal', () => {
    const { mono, privat, file, shown, proposalOf, tx } = builtInSetup();
    file(mono, [
      { bank_description: 'Jar', original_amount: -200, time: '10:56:11' },
      { bank_description: 'Sent', original_amount: -200, time: '15:26:41' },
    ]);
    file(privat, [
      { bank_description: 'Received', original_amount: 200, time: '15:26:42', account_number: '11112222' },
    ]);

    expect(shown('Jar')).toEqual([null, 'unmatched']);
    expect(shown('Sent')).toEqual(['Transfer to Privat Card', 'sure']);
    expect(shown('Received')).toEqual(['Transfer from Monobank Black', 'sure']);
    expect(proposalOf('Received')?.matches.map((match) => match.target?.id)).toEqual([tx('Sent')]);
  });

  it('money that passes through an account is paired by the time, and the pair left without the taken ones is Sure', () => {
    const { mono, privat, file, shown } = builtInSetup();
    file(mono, [
      { bank_description: 'Sent', original_amount: -200, time: '16:30:00' },
      { bank_description: 'Passing in', original_amount: 200, time: '16:30:00', account_number: '26205678' },
      { bank_description: 'Passing out', original_amount: -200, time: '21:36:00', account_number: '26205678' },
    ]);
    file(privat, [{ bank_description: 'Arrived', original_amount: 200, time: '23:15:00', account_number: '11112222' }]);

    expect(shown('Sent')).toEqual(['Transfer to Monobank Main', 'sure']);
    expect(shown('Passing in')).toEqual(['Transfer from Monobank Black', 'sure']);
    expect(shown('Passing out')).toEqual(['Transfer to Privat Card', 'sure']);
    expect(shown('Arrived')).toEqual(['Transfer from Monobank Main', 'sure']);
  });

  it('two transfers of one amount on one day, each with its other side within seconds, are two Sure pairs', () => {
    const { mono, privat, file, shown } = builtInSetup();
    file(mono, [
      { bank_description: 'Out of Main', original_amount: -200, time: '12:35:41', account_number: '26205678' },
      { bank_description: 'To Main', original_amount: -200, time: '12:56:42' },
      { bank_description: 'From Black', original_amount: 200, time: '12:56:43', account_number: '26205678' },
    ]);
    file(privat, [
      { bank_description: 'Into Card', original_amount: 200, time: '12:35:41', account_number: '11112222' },
    ]);

    expect(shown('Out of Main')).toEqual(['Transfer to Privat Card', 'sure']);
    expect(shown('Into Card')).toEqual(['Transfer from Monobank Main', 'sure']);
    expect(shown('To Main')).toEqual(['Transfer to Monobank Main', 'sure']);
    expect(shown('From Black')).toEqual(['Transfer from Monobank Black', 'sure']);
  });

  it('two exact targets less than 30 seconds apart stay a Choice', () => {
    const { mono, privat, file, shown } = builtInSetup();
    file(mono, [
      { bank_description: 'Out', original_amount: -200, time: '10:00:00' },
      { bank_description: 'In main', original_amount: 200, time: '10:00:05', account_number: '26205678' },
    ]);
    file(privat, [{ bank_description: 'In card', original_amount: 200, time: '10:00:10', account_number: '11112222' }]);

    expect(shown('Out')).toEqual(['2 options', 'choice']);
    expect(shown('In main')).toEqual(['Transfer from Monobank Black', 'suggestion']);
    expect(shown('In card')).toEqual(['Transfer from Monobank Black', 'suggestion']);
  });

  it('equal transfers left once the time took one of them are paired by their place among those left', () => {
    const { mono, privat, file, shown, proposalOf, tx } = builtInSetup();
    file(mono, [
      { bank_description: 'Early out', original_amount: -200, time: '09:00:00' },
      { bank_description: 'Late out', original_amount: -200, time: '10:00:00' },
    ]);
    file(privat, [
      { bank_description: 'At once', original_amount: 200, time: '10:00:01', account_number: '11112222' },
      { bank_description: 'Later', original_amount: 200, time: '11:00:00', account_number: '11112222' },
    ]);

    expect(shown('Late out')).toEqual(['Transfer to Privat Card', 'sure']);
    expect(proposalOf('Late out')?.matches.map((match) => match.target?.id)).toEqual([tx('At once')]);
    expect(shown('Early out')).toEqual(['Transfer to Privat Card', 'sure']);
    expect(proposalOf('Early out')?.matches.map((match) => match.target?.id)).toEqual([tx('Later')]);
    expect(shown('Later')).toEqual(['Transfer from Monobank Black', 'sure']);
  });

  it('a payment imported later, as near in time to the money received as the one that took it, breaks that pair, and the payment of before takes its other target', () => {
    const { mono, privat, file, shown } = builtInSetup();
    file(mono, [
      { bank_description: 'Out', original_amount: -200, time: '10:00:00' },
      { bank_description: 'In main', original_amount: 200, date: '2026-03-04', account_number: '26205678' },
    ]);
    file(privat, [{ bank_description: 'In card', original_amount: 200, time: '10:00:05', account_number: '11112222' }]);
    expect(shown('Out')).toEqual(['Transfer to Privat Card', 'sure']);
    expect(shown('In main')).toEqual([null, 'unmatched']);

    file(mono, [{ bank_description: 'Rival', original_amount: -200, time: '10:00:10', account_number: '26205678' }]);

    expect(shown('Out')).toEqual(['Transfer to Monobank Main', 'sure']);
    expect(shown('In main')).toEqual(['Transfer from Monobank Black', 'sure']);
    expect(shown('In card')).toEqual(['Transfer from Monobank Main', 'sure']);
    expect(shown('Rival')).toEqual(['Transfer to Privat Card', 'sure']);
  });

  it('money that passes through an account without times: each side takes the target that has no other pair, and all four are Sure', () => {
    const { mono, privat, file, shown, proposalOf, tx } = builtInSetup();
    file(mono, [
      { bank_description: 'Sent', original_amount: -200 },
      { bank_description: 'Passing in', original_amount: 200, account_number: '26205678' },
      { bank_description: 'Passing out', original_amount: -200, account_number: '26205678' },
    ]);
    file(privat, [{ bank_description: 'Arrived', original_amount: 200, account_number: '11112222' }]);
    const targets = (description: string) => proposalOf(description)?.matches.map((match) => match.target?.id);

    expect(shown('Sent')).toEqual(['Transfer to Monobank Main', 'sure']);
    expect(targets('Sent')).toEqual([tx('Passing in')]);
    expect(shown('Passing in')).toEqual(['Transfer from Monobank Black', 'sure']);
    expect(shown('Passing out')).toEqual(['Transfer to Privat Card', 'sure']);
    expect(shown('Arrived')).toEqual(['Transfer from Monobank Main', 'sure']);
    expect(targets('Arrived')).toEqual([tx('Passing out')]);
  });

  it('a payment imported later that gives one of two targets a second pair leaves the other target as the only possible one', () => {
    const { mono, privat, file, shown } = builtInSetup();
    file(mono, [
      { bank_description: 'Sent', original_amount: -200 },
      { bank_description: 'Passing in', original_amount: 200, account_number: '26205678' },
    ]);
    file(privat, [{ bank_description: 'Arrived', original_amount: 200, account_number: '11112222' }]);
    expect(shown('Sent')).toEqual(['2 options', 'choice']);
    expect(shown('Passing in')).toEqual(['Transfer from Monobank Black', 'suggestion']);

    file(mono, [{ bank_description: 'Passing out', original_amount: -200, account_number: '26205678' }]);

    expect(shown('Sent')).toEqual(['Transfer to Monobank Main', 'sure']);
    expect(shown('Passing in')).toEqual(['Transfer from Monobank Black', 'sure']);
    expect(shown('Arrived')).toEqual(['Transfer from Monobank Main', 'sure']);
  });

  it('a transaction the conditions of Opposite side of transfer do not fit is no target of it, and one of two targets left out leaves the other Sure', () => {
    const setup = builtInSetup();
    const { services, mono, privat, file, shown } = setup;
    file(mono, [{ bank_description: 'Out', original_amount: -200 }]);
    file(privat, [
      { bank_description: 'Cashback', original_amount: 200, account_number: '11112222', bank_category: '5411' },
    ]);
    expect(shown('Out')).toEqual(['Transfer to Privat Card', 'sure']);

    unwrap(
      services.rules.update(builtInOf(setup, 'transfer').id, {
        conditions: [{ field: 'bank_category', operator: 'is not between', values: [5000, 5999] }],
      }),
    );
    expect(shown('Cashback')).toEqual([null, 'unmatched']);
    expect(shown('Out')).toEqual([null, 'unmatched']);

    file(mono, [{ bank_description: 'In', original_amount: 200, account_number: '26205678' }]);
    expect(shown('Out')).toEqual(['Transfer to Monobank Main', 'sure']);
    expect(shown('In')).toEqual(['Transfer from Monobank Black', 'sure']);
  });

  it('a transaction whose counterparty account is the number of an own account has targets only on that account, from both sides', () => {
    const { mono, privat, file, shown } = builtInSetup();
    file(mono, [
      { bank_description: 'Out', original_amount: -200, bank_counterparty_account: '1111 2222/0800' },
      { bank_description: 'In main', original_amount: 200, account_number: '26205678' },
    ]);
    file(privat, [{ bank_description: 'In card', original_amount: 200, account_number: '11112222' }]);

    expect(shown('Out')).toEqual(['Transfer to Privat Card', 'sure']);
    expect(shown('In card')).toEqual(['Transfer from Monobank Black', 'sure']);
    expect(shown('In main')).toEqual([null, 'unmatched']);
  });

  it('a counterparty account that names an own account without a pair on it leaves the transaction Unmatched, and a masked number or the number of no own account changes nothing', () => {
    const { mono, file, shown } = builtInSetup();
    file(mono, [
      { bank_description: 'Out', original_amount: -200, bank_counterparty_account: '11112222' },
      { bank_description: 'In main', original_amount: 200, account_number: '26205678' },
      { bank_description: 'Masked', original_amount: -300, bank_counterparty_account: '1111****' },
      { bank_description: 'Foreign', original_amount: -400, bank_counterparty_account: '99990000' },
      { bank_description: 'In 300', original_amount: 300, account_number: '26205678' },
      { bank_description: 'In 400', original_amount: 400, account_number: '26205678' },
    ]);

    expect(shown('Out')).toEqual([null, 'unmatched']);
    expect(shown('In main')).toEqual([null, 'unmatched']);
    expect(shown('Masked')).toEqual(['Transfer to Monobank Main', 'sure']);
    expect(shown('Foreign')).toEqual(['Transfer to Monobank Main', 'sure']);
  });

  it('a close target on the account a counterparty account names is Sure from both sides while it is the only target on that account, and a Suggestion with two', () => {
    const { mono, privat, file, shown, proposalOf } = builtInSetup();
    file(mono, [{ bank_description: 'Out', original_amount: -200, bank_counterparty_account: '11112222' }]);
    file(privat, [{ bank_description: 'In', original_amount: 196, date: '2026-03-08', account_number: '11112222' }]);

    expect(shown('Out')).toEqual(['Transfer to Privat Card', 'sure']);
    expect(shown('In')).toEqual(['Transfer from Monobank Black', 'sure']);
    expect(proposalOf('Out')?.matches[0].rules[0].lines).toEqual(['Account named, amount within 3%, 5 days later']);

    file(privat, [{ bank_description: 'Other', original_amount: 197, date: '2026-03-09', account_number: '11112222' }]);
    expect(shown('Out')).toEqual(['2 options', 'choice']);
    expect(proposalOf('Out')?.matches.map((match) => match.rules[0].lines)).toEqual([
      ['Amount within 3%, 5 days later'],
      ['Amount within 3%, 6 days later'],
    ]);
    expect(shown('In')).toEqual(['Transfer from Monobank Black', 'suggestion']);
  });

  it('a changed number of an account gives the proposals of the transactions that name it again', () => {
    const { services, mono, privat, card, file, shown } = builtInSetup();
    file(mono, [
      { bank_description: 'Out', original_amount: -200, bank_counterparty_account: '77778888' },
      { bank_description: 'In main', original_amount: 200, account_number: '26205678' },
    ]);
    file(privat, [{ bank_description: 'In card', original_amount: 200, account_number: '11112222' }]);
    expect(shown('Out')).toEqual(['2 options', 'choice']);

    unwrap(services.accounts.update(card.id, { account_number: '77778888' }));

    expect(shown('Out')).toEqual(['Transfer to Privat Card', 'sure']);
    expect(shown('In card')).toEqual(['Transfer from Monobank Black', 'sure']);
    expect(shown('In main')).toEqual([null, 'unmatched']);
  });

  it('a transfer between two accounts of one institution is looked for within 1 day only, and one between two institutions within the days of the rule', () => {
    const { mono, privat, file, shown } = builtInSetup();
    file(mono, [
      { bank_description: 'Next day', original_amount: -200 },
      { bank_description: 'In next day', original_amount: 200, date: '2026-03-04', account_number: '26205678' },
      { bank_description: 'Two days', original_amount: -300 },
      { bank_description: 'In two days', original_amount: 300, date: '2026-03-05', account_number: '26205678' },
      { bank_description: 'Close', original_amount: -400 },
      { bank_description: 'In close', original_amount: 396, date: '2026-03-06', account_number: '26205678' },
      { bank_description: 'To Privat', original_amount: -500 },
    ]);
    file(privat, [
      { bank_description: 'In Privat', original_amount: 500, date: '2026-03-05', account_number: '11112222' },
    ]);

    expect(shown('Next day')).toEqual(['Transfer to Monobank Main', 'sure']);
    expect(shown('Two days')).toEqual([null, 'unmatched']);
    expect(shown('In two days')).toEqual([null, 'unmatched']);
    expect(shown('Close')).toEqual([null, 'unmatched']);
    expect(shown('To Privat')).toEqual(['Transfer to Privat Card', 'sure']);
  });

  it('a counterparty account names an account by its IBAN, typed in groups and in lower case', () => {
    const { services, mono, privat, card, file, shown } = builtInSetup();
    unwrap(services.accounts.update(card.id, { iban: 'CZ6508000000192000145399' }));
    file(mono, [
      {
        bank_description: 'Out',
        original_amount: -200,
        bank_counterparty_account: 'cz65 0800 0000 1920 0014 5399',
      },
      { bank_description: 'In main', original_amount: 200, account_number: '26205678' },
    ]);
    file(privat, [{ bank_description: 'In card', original_amount: 200, account_number: '11112222' }]);

    expect(shown('Out')).toEqual(['Transfer to Privat Card', 'sure']);
    expect(shown('In main')).toEqual([null, 'unmatched']);
  });
});

/**
 * The account Wallet of Cash, and `cash` to import rows of it as one file, `EUR` on 2026-03-03 by default, by the
 * steps given as `file` of `builtInSetup` takes them.
 */
function wallet(setup: Setup) {
  const account = addAccount(setup.services, { name: 'Wallet' });
  const cash = (rows: Record<string, string | number>[], steps: Record<string, string>[] = [{}]) => {
    const filled = rows.map((row): Record<string, string | number> => ({
      date: '2026-03-03',
      original_currency: 'EUR',
      ...row,
    }));
    const header = [...new Set(filled.flatMap((row) => Object.keys(row)))];
    const data = [header, ...filled.map((row) => header.map((key) => String(row[key] ?? '')))];
    return unwrap(
      setup.services.transactions.importStatement(
        steps.map((own, index) => ({
          name: `Step ${index + 1}`,
          rows: data,
          columns: { ...Object.fromEntries(header.map((key) => [key, key])), ...own },
        })),
        { institution_id: CASH_INSTITUTION_ID, account_id: account.id, file_name: 'cash.csv' },
      ),
    );
  };
  return { account, cash };
}

describe('ProposalService: built-in rules, cash transfers', () => {
  it('a withdrawal and its cash get their proposal by Opposite side of cash transfer, and a pair of two bank accounts by Opposite side of transfer', () => {
    const setup = builtInSetup();
    const { mono, privat, file, shown, proposalOf } = setup;
    const { cash } = wallet(setup);
    file(mono, [
      { bank_description: 'ATM', original_amount: -200 },
      { bank_description: 'Out', original_amount: -300 },
    ]);
    cash([{ bank_description: 'Cash', original_amount: 200 }]);
    file(privat, [{ bank_description: 'In', original_amount: 300, account_number: '11112222' }]);

    expect(shown('ATM')).toEqual(['Transfer to Cash Wallet', 'sure']);
    expect(shown('Cash')).toEqual(['Transfer from Monobank Black', 'sure']);
    expect(proposalOf('ATM')?.matches[0].rules[0].name).toBe('Built-in: Opposite side of cash transfer');
    expect(proposalOf('Out')?.matches[0].rules[0].name).toBe('Built-in: Opposite side of transfer');
  });

  it('with Opposite side of cash transfer disabled a withdrawal and its cash get no proposal, and with Opposite side of transfer disabled they still get theirs', () => {
    const setup = builtInSetup();
    const { services, mono, privat, file, shown } = setup;
    const { cash } = wallet(setup);
    file(mono, [
      { bank_description: 'ATM', original_amount: -200 },
      { bank_description: 'Out', original_amount: -300 },
    ]);
    cash([{ bank_description: 'Cash', original_amount: 200 }]);
    file(privat, [{ bank_description: 'In', original_amount: 300, account_number: '11112222' }]);

    unwrap(services.rules.update(builtInOf(setup, 'cash').id, { enabled: false }));
    expect(shown('ATM')).toEqual([null, 'unmatched']);
    expect(shown('Cash')).toEqual([null, 'unmatched']);
    expect(shown('Out')).toEqual(['Transfer to Privat Card', 'sure']);

    unwrap(services.rules.update(builtInOf(setup, 'cash').id, { enabled: true }));
    unwrap(services.rules.update(builtInOf(setup, 'transfer').id, { enabled: false }));
    expect(shown('ATM')).toEqual(['Transfer to Cash Wallet', 'sure']);
    expect(shown('Out')).toEqual([null, 'unmatched']);
  });

  it('the conditions of Opposite side of cash transfer are checked on the transaction of the bank, never on the one of cash', () => {
    const setup = builtInSetup();
    const { services, mono, file, shown, proposalOf, tx } = setup;
    const { cash } = wallet(setup);
    unwrap(
      services.rules.update(builtInOf(setup, 'cash').id, {
        conditions: [{ field: 'description', operator: 'contains', values: ['ATM'] }],
      }),
    );
    file(mono, [
      { bank_description: 'ATM withdrawal', original_amount: -200 },
      { bank_description: 'Purchase', original_amount: -200, account_number: '26205678' },
    ]);
    cash([{ bank_description: 'Cash', original_amount: 200 }]);

    expect(shown('ATM withdrawal')).toEqual(['Transfer to Cash Wallet', 'sure']);
    expect(shown('Cash')).toEqual(['Transfer from Monobank Black', 'sure']);
    expect(proposalOf('Cash')?.matches[0].target?.id).toBe(tx('ATM withdrawal'));
    expect(shown('Purchase')).toEqual([null, 'unmatched']);
  });

  it('a transaction the conditions of Opposite side of transfer leave out still gets its cash by Opposite side of cash transfer', () => {
    const setup = builtInSetup();
    const { services, mono, file, shown } = setup;
    const { cash } = wallet(setup);
    unwrap(
      services.rules.update(builtInOf(setup, 'transfer').id, {
        conditions: [{ field: 'description', operator: 'does not contain', values: ['ATM'] }],
      }),
    );
    file(mono, [
      { bank_description: 'ATM withdrawal', original_amount: -200 },
      { bank_description: 'In main', original_amount: 200, account_number: '26205678' },
    ]);
    cash([{ bank_description: 'Cash', original_amount: 200 }]);

    expect(shown('ATM withdrawal')).toEqual(['Transfer to Cash Wallet', 'sure']);
    expect(shown('In main')).toEqual([null, 'unmatched']);
  });

  it('money out that a transaction of a bank and a transaction of cash both have as their exact target is contested: both are a Suggestion', () => {
    const setup = builtInSetup();
    const { mono, privat, file, shown } = setup;
    const { cash } = wallet(setup);
    file(mono, [{ bank_description: 'Out', original_amount: -200 }]);
    file(privat, [{ bank_description: 'In', original_amount: 200, account_number: '11112222' }]);
    cash([{ bank_description: 'Cash', original_amount: 200 }]);

    expect(shown('In')).toEqual(['Transfer from Monobank Black', 'suggestion']);
    expect(shown('Cash')).toEqual(['Transfer from Monobank Black', 'suggestion']);
  });

  it('the two legs of an exchange of cash get their proposal by Opposite side of cash transfer', () => {
    const setup = builtInSetup();
    const { shown, proposalOf } = setup;
    const { cash } = wallet(setup);
    cash([
      {
        bank_description: 'Euros',
        original_amount: -100,
        bank_counterparty_amount: 2480,
        bank_counterparty_currency: 'CZK',
      },
      { bank_description: 'Crowns', original_amount: 2480, original_currency: 'CZK' },
    ]);

    expect(shown('Euros')).toEqual(['Transfer to Cash Wallet', 'sure']);
    expect(proposalOf('Euros')?.matches[0].rules[0].name).toBe('Built-in: Opposite side of cash transfer');
  });

  it('cash moved between two places of cash by two steps from one row of one file is Sure by the row, and another payment of the same amount is no target of it', () => {
    const setup = builtInSetup();
    const { services, mono, file, shown, proposalOf, tx } = setup;
    const { cash } = wallet(setup);
    const safe = addAccount(services, { name: 'Safe' });
    cash(
      [{ bank_description: 'Taken', original_amount: -200, put: 200, put_note: 'Put', put_account: safe.id }],
      [
        { put: '', put_note: '', put_account: '' },
        {
          original_amount: '',
          put: 'original_amount',
          bank_description: '',
          put_note: 'bank_description',
          put_account: 'account_id',
        },
      ],
    );
    file(mono, [{ bank_description: 'Other out', original_amount: -200, account_number: '26205678' }]);

    expect(shown('Taken')).toEqual(['Transfer to Cash Safe', 'sure']);
    expect(shown('Put')).toEqual(['Transfer from Cash Wallet', 'sure']);
    expect(proposalOf('Put')?.matches.map((match) => match.target?.id)).toEqual([tx('Taken')]);
    expect(proposalOf('Taken')?.matches[0].rules[0].lines[0]).toBe('Same row of the statement');
    expect(shown('Other out')).toEqual([null, 'unmatched']);
  });
});

describe('ProposalService: built-in rules, transfers of one row', () => {
  it('money moved between two bank accounts by two steps from one row of one file is Sure by the row, whatever its amounts, and another payment of the same amount is no target of it', () => {
    const { mono, privat, file, shown, proposalOf, tx } = builtInSetup();
    file(
      mono,
      [
        {
          bank_description: 'Sold',
          original_amount: -200,
          got: 150,
          got_note: 'Bought',
          got_account: '26205678',
        },
      ],
      [
        { got: '', got_note: '', got_account: '' },
        {
          original_amount: '',
          got: 'original_amount',
          bank_description: '',
          got_note: 'bank_description',
          account_number: '',
          got_account: 'account_number',
        },
      ],
    );
    file(privat, [{ bank_description: 'Other in', original_amount: 200, account_number: '11112222' }]);

    expect(shown('Sold')).toEqual(['Transfer to Monobank Main', 'sure']);
    expect(shown('Bought')).toEqual(['Transfer from Monobank Black', 'sure']);
    expect(proposalOf('Sold')?.matches.map((match) => match.target?.id)).toEqual([tx('Bought')]);
    expect(proposalOf('Sold')?.matches[0].rules[0].name).toBe('Built-in: Opposite side of transfer');
    expect(proposalOf('Sold')?.matches[0].rules[0].lines[0]).toBe('Same row of the statement');
    expect(shown('Other in')).toEqual([null, 'unmatched']);
  });
});

describe('ProposalService: built-in rules, one row with dates far apart', () => {
  it('two sides of one row dated 60 days apart stay each the target of the other after a later import next to one of them', () => {
    const { mono, privat, file, shown, proposalOf, tx } = builtInSetup();
    file(
      mono,
      [
        {
          bank_description: 'Sold',
          original_amount: -200,
          got: 150,
          got_note: 'Bought',
          got_date: '2026-01-02',
          got_account: '26205678',
        },
      ],
      [
        { got: '', got_note: '', got_date: '', got_account: '' },
        {
          original_amount: '',
          got: 'original_amount',
          bank_description: '',
          got_note: 'bank_description',
          date: '',
          got_date: 'date',
          account_number: '',
          got_account: 'account_number',
        },
      ],
    );
    expect(shown('Sold')).toEqual(['Transfer to Monobank Main', 'sure']);

    file(privat, [{ bank_description: 'Other in', original_amount: 200, account_number: '11112222' }]);

    expect(shown('Sold')).toEqual(['Transfer to Monobank Main', 'sure']);
    expect(proposalOf('Sold')?.matches.map((match) => match.target?.id)).toEqual([tx('Bought')]);
    expect(shown('Bought')).toEqual(['Transfer from Monobank Black', 'sure']);
    expect(shown('Other in')).toEqual([null, 'unmatched']);
  });

  it('a tax and its income of one row of one statement dated 10 days apart are matched by the row', () => {
    const { xtb, file, proposalOf, tx } = builtInSetup();
    file(
      xtb,
      [
        {
          bank_description: 'Dividend',
          original_amount: 10,
          tax: -1.5,
          tax_note: 'Tax',
          tax_date: '2026-02-26',
          original_currency: 'USD',
          date: '2026-03-08',
          bank_asset: 'AAPL',
          account_number: '33334444',
        },
      ],
      [
        { tax: '', tax_note: '', tax_date: '' },
        {
          original_amount: '',
          tax: 'original_amount',
          bank_description: '',
          tax_note: 'bank_description',
          date: '',
          tax_date: 'date',
        },
      ],
    );

    const tax = proposalOf('Tax');
    expect(tax?.matches.map((match) => match.target?.id)).toEqual([tx('Dividend')]);
    expect(tax?.matches[0].rules[0].lines[0]).toBe('Same row of the statement');
    expect(tax?.level).toBe('sure');
  });
});

describe('ProposalService: built-in rules, an exchange with its fee of one row', () => {
  it('a row read by three steps as money out, money in, and a fee keeps the transfer of the two sides Sure, and the fee is no side of it', () => {
    const { mono, file, shown, proposalOf, tx } = builtInSetup();
    file(
      mono,
      [
        {
          bank_description: 'Sold',
          original_amount: -200,
          got: 200,
          got_note: 'Bought',
          got_account: '26205678',
          fee: -3,
          fee_note: 'Fee',
        },
      ],
      [
        { got: '', got_note: '', got_account: '', fee: '', fee_note: '' },
        {
          original_amount: '',
          got: 'original_amount',
          bank_description: '',
          got_note: 'bank_description',
          account_number: '',
          got_account: 'account_number',
          fee: '',
          fee_note: '',
        },
        {
          original_amount: '',
          fee: 'original_amount',
          bank_description: '',
          fee_note: 'bank_description',
          got: '',
          got_note: '',
          got_account: '',
        },
      ],
    );

    expect(shown('Sold')).toEqual(['Transfer to Monobank Main', 'sure']);
    expect(shown('Bought')).toEqual(['Transfer from Monobank Black', 'sure']);
    expect(proposalOf('Bought')?.matches.map((match) => match.target?.id)).toEqual([tx('Sold')]);
    expect(proposalOf('Bought')?.matches[0].rules[0].lines[0]).toBe('Same amount the same day');
    expect(shown('Fee')).toEqual([null, 'unmatched']);
  });
});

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

/** A purchase `-45.00 UAH SILPO 123` on 2 Mar and its refund `+45.00` on 10 Mar, on Card of Privat. */
function purchaseAndRefund(setup: Setup, refund = 45) {
  setup.file(setup.privat, [
    {
      bank_description: 'SILPO 123',
      original_amount: -45,
      original_currency: 'UAH',
      date: '2026-03-02',
      account_number: '11112222',
    },
    {
      bank_description: 'Return SILPO 123',
      original_amount: refund,
      original_currency: 'UAH',
      date: '2026-03-10',
      account_number: '11112222',
    },
  ]);
}

/** A rule of the user: by default `Silpo`, description is `SILPO 123`, Expense of Groceries, Sure. */
function ruleOf(setup: Setup, values: Record<string, unknown> = {}) {
  return unwrap(
    setup.services.rules.create({
      name: 'Silpo',
      conditions: [{ field: 'description', operator: 'is', values: ['SILPO 123'] }],
      results: [{ action: 'create', table: 'expenses', category_id: setup.groceries.id }],
      level: 'sure',
      ...values,
    }),
  );
}

/** A trade `-1000.00 USD` on 7 Mar of Trading of XTB with its commission `2.00`, and its fee `-2.00 USD` that day. */
function tradeAndFee(setup: Setup, values: Record<string, string | number> = {}) {
  setup.file(setup.xtb, [
    {
      bank_description: 'Trade',
      original_amount: -1000,
      bank_commission_amount: 2,
      original_currency: 'USD',
      date: '2026-03-07',
      account_number: '33334444',
      ...values,
    },
    {
      bank_description: 'Fee',
      original_amount: -2,
      original_currency: 'USD',
      date: '2026-03-07',
      account_number: '33334444',
    },
  ]);
}

/** A dividend `+10.00 USD` of AAPL on 8 Mar on Trading of XTB, and its tax `-1.50 USD`, the tax `days` later. */
function dividendAndTax(setup: Setup, days = 0) {
  setup.file(setup.xtb, [
    {
      bank_description: 'Dividend',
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
      date: `2026-03-${String(8 + days).padStart(2, '0')}`,
      bank_asset: 'AAPL',
      account_number: '33334444',
    },
  ]);
}

describe('ProposalService: built-in rules, a target that counts', () => {
  it('a refund whose purchase is approved as one expense gets Refund of Expense · Groceries', () => {
    const setup = builtInSetup();
    purchaseAndRefund(setup);

    recordOf(setup, setup.tx('SILPO 123'), 'expenses', { category_id: setup.groceries.id });

    expect(setup.shown('Return SILPO 123')).toEqual(['Refund of Expense · Groceries', 'sure']);
  });

  it('a refund whose purchase is pending with a Sure proposal of an expense gets the same label by that proposal', () => {
    const setup = builtInSetup();
    purchaseAndRefund(setup);

    ruleOf(setup);

    expect(setup.shown('SILPO 123')).toEqual(['Expense · Groceries', 'sure']);
    expect(setup.shown('Return SILPO 123')).toEqual(['Refund of Expense · Groceries', 'sure']);
  });

  it('a refund whose purchase is pending with a Suggestion, a Choice, a Conflict, or no proposal gets Refund of purchase with its date', () => {
    const setup = builtInSetup();
    purchaseAndRefund(setup);
    expect(setup.shown('Return SILPO 123')).toEqual(['Refund of purchase, 2 Mar', 'sure']);

    const rule = ruleOf(setup, { level: 'suggestion' });
    expect(setup.shown('Return SILPO 123')).toEqual(['Refund of purchase, 2 Mar', 'sure']);

    unwrap(
      setup.services.rules.update(rule.id, {
        results: [
          { action: 'create', table: 'expenses', category_id: setup.groceries.id },
          { action: 'create', table: 'expenses', category_id: setup.subscriptions.id },
        ],
      }),
    );
    expect(setup.shown('SILPO 123')).toEqual(['2 options', 'choice']);
    expect(setup.shown('Return SILPO 123')).toEqual(['Refund of purchase, 2 Mar', 'sure']);

    unwrap(
      setup.services.rules.update(rule.id, {
        results: [{ action: 'create', table: 'expenses', category_id: setup.groceries.id }],
      }),
    );
    ruleOf(setup, {
      name: 'Silpo food',
      results: [{ action: 'create', table: 'expenses', category_id: setup.subscriptions.id }],
    });
    expect(setup.shown('SILPO 123')).toEqual(['Several matches', 'conflict']);
    expect(setup.shown('Return SILPO 123')).toEqual(['Refund of purchase, 2 Mar', 'sure']);
  });

  it('a purchase made into two expenses, or into a refund, or pending with a Sure proposal of another table, is no target', () => {
    const twice = builtInSetup();
    purchaseAndRefund(twice);
    recordOf(twice, twice.tx('SILPO 123'), 'expenses', { category_id: twice.groceries.id, original_amount: 40 });
    recordOf(twice, twice.tx('SILPO 123'), 'expenses', { category_id: twice.groceries.id, original_amount: 5 });
    expect(twice.shown('Return SILPO 123')).toEqual([null, 'unmatched']);

    const refunded = builtInSetup();
    purchaseAndRefund(refunded);
    recordOf(refunded, refunded.tx('SILPO 123'), 'expenses', {
      category_id: refunded.groceries.id,
      original_amount: -45,
    });
    expect(refunded.shown('Return SILPO 123')).toEqual([null, 'unmatched']);

    const other = builtInSetup();
    purchaseAndRefund(other);
    ruleOf(other, { results: [{ action: 'create', table: 'taxes', tax_type: 'military' }] });
    expect(other.shown('Return SILPO 123')).toEqual([null, 'unmatched']);
  });

  it('a purchase whose linked refunds leave less than the refund is no target: with a refund of all of it none, with a refund of 12.00 of 45.00 a target for 33.00 and none for 40.00, and a refund in another currency takes nothing', () => {
    const setup = builtInSetup();
    const { services, privat, file, tx, shown, groceries } = setup;
    purchaseAndRefund(setup, 12);
    const expense = recordOf(setup, tx('SILPO 123'), 'expenses', { category_id: groceries.id });
    const refund = recordOf(setup, tx('Return SILPO 123'), 'expenses', { category_id: groceries.id });
    unwrap(services.refunds.link('expenses', refund.id, expense.id));
    file(privat, [
      {
        bank_description: 'SILPO 123 back',
        original_amount: 33,
        original_currency: 'UAH',
        date: '2026-03-11',
        account_number: '11112222',
      },
      {
        bank_description: 'SILPO 123 more',
        original_amount: 40,
        original_currency: 'UAH',
        date: '2026-03-11',
        account_number: '11112222',
      },
    ]);
    expect(shown('SILPO 123 back')).toEqual(['Refund of Expense · Groceries', 'suggestion']);
    expect(shown('SILPO 123 more')).toEqual([null, 'unmatched']);

    unwrap(
      services.expenses.create({
        date: '2026-03-12',
        original_amount: -20,
        original_currency: 'EUR',
        category_id: groceries.id,
        refund_of_id: expense.id,
      }),
    );
    expect(shown('SILPO 123 back')).toEqual(['Refund of Expense · Groceries', 'suggestion']);

    unwrap(
      services.expenses.create({
        date: '2026-03-12',
        original_amount: -33,
        original_currency: 'UAH',
        category_id: groceries.id,
        refund_of_id: expense.id,
      }),
    );
    expect(shown('SILPO 123 back')).toEqual([null, 'unmatched']);
  });

  it('a fee gets Commission of Investment, of Income · Salary, or of Transfer by the one record of its approved operation', () => {
    const investment = builtInSetup();
    tradeAndFee(investment, { bank_asset: 'AAPL', bank_quantity: 5 });
    recordOf(investment, investment.tx('Trade'), 'investments');
    expect(investment.shown('Fee')).toEqual(['Commission of Investment', 'sure']);

    const income = builtInSetup();
    tradeAndFee(income, { original_amount: 1000 });
    recordOf(income, income.tx('Trade'), 'incomes', { category_id: income.salary.id });
    expect(income.shown('Fee')).toEqual(['Commission of Income · Salary', 'sure']);

    const transfer = builtInSetup();
    tradeAndFee(transfer);
    recordOf(transfer, transfer.tx('Trade'), 'transfers', { type: 'transfer' });
    expect(transfer.shown('Fee')).toEqual(['Commission of Transfer', 'sure']);
  });

  it('a fee whose operation is pending with a Sure proposal of a transfer gets Commission of Transfer, and with a proposal that is not Sure Commission of operation with its date', () => {
    const setup = builtInSetup();
    tradeAndFee(setup);
    expect(setup.shown('Fee')).toEqual(['Commission of operation, 7 Mar', 'sure']);

    setup.file(setup.mono, [
      {
        bank_description: 'Deposit',
        original_amount: 1000,
        original_currency: 'USD',
        date: '2026-03-07',
        account_number: '26205678',
      },
    ]);

    expect(setup.shown('Trade')).toEqual(['Transfer to Monobank Main', 'sure']);
    expect(setup.shown('Fee')).toEqual(['Commission of Transfer', 'sure']);
  });

  it('a fee whose operation is an expense, approved or by a Sure proposal, gets the proposal of the rules of the user', () => {
    const setup = builtInSetup();
    tradeAndFee(setup);
    ruleOf(setup, {
      name: 'Fees',
      conditions: [{ field: 'description', operator: 'is', values: ['Fee'] }],
      results: [{ action: 'create', table: 'commissions', commission_type: 'broker' }],
      level: 'suggestion',
    });
    ruleOf(setup, { name: 'Trades', conditions: [{ field: 'description', operator: 'is', values: ['Trade'] }] });

    expect(setup.shown('Fee')).toEqual(['Commission · broker', 'suggestion']);

    recordOf(setup, setup.tx('Trade'), 'expenses', { category_id: setup.groceries.id });
    expect(setup.shown('Fee')).toEqual(['Commission · broker', 'suggestion']);
  });

  it('a tax gets Tax of Dividend or Tax of Income · Salary by the record or the Sure proposal of its income, and Tax of income with its date otherwise', () => {
    const pending = builtInSetup();
    dividendAndTax(pending);
    expect(pending.shown('Tax')).toEqual(['Tax of income, 8 Mar', 'sure']);
    ruleOf(pending, {
      name: 'Dividends',
      conditions: [{ field: 'description', operator: 'is', values: ['Dividend'] }],
      results: [{ action: 'create', table: 'dividends' }],
    });
    expect(pending.shown('Tax')).toEqual(['Tax of Dividend', 'sure']);

    const income = builtInSetup();
    dividendAndTax(income);
    recordOf(income, income.tx('Dividend'), 'incomes', { category_id: income.salary.id });
    expect(income.shown('Tax')).toEqual(['Tax of Income · Salary', 'sure']);
  });

  it('a tax dated a day after its dividend is a Suggestion, and Sure once the exact days of the rule are 1', () => {
    const setup = builtInSetup();
    dividendAndTax(setup, 1);
    expect(setup.shown('Tax')).toEqual(['Tax of income, 8 Mar', 'suggestion']);

    const tax = setup.services.rules.list({ kind: ['builtin'] }).items.find((rule) => rule.kind === 'tax');
    unwrap(setup.services.rules.update(tax?.id ?? 0, { exact_days: 1 }));

    expect(setup.shown('Tax')).toEqual(['Tax of income, 8 Mar', 'sure']);
  });

  it('the proposal of a target is read without its own candidates of a refund, a commission, and a tax', () => {
    const setup = builtInSetup();
    setup.file(setup.xtb, [
      {
        bank_description: 'Sale',
        original_amount: 50,
        original_currency: 'USD',
        date: '2026-03-07',
        bank_asset: 'AAPL',
        account_number: '33334444',
      },
      {
        bank_description: 'Trade',
        original_amount: -45,
        bank_commission_amount: 2,
        original_currency: 'USD',
        date: '2026-03-07',
        bank_asset: 'AAPL',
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

    expect(setup.shown('Trade')).toEqual(['Tax of income, 7 Mar', 'sure']);
    expect(setup.shown('Fee')).toEqual(['Commission of operation, 7 Mar', 'sure']);
  });

  it('a certain target hides the uncertain ones of the rule: a tax next to a dividend with a Sure proposal and an income with none gets Tax of Dividend, and with two incomes without a Sure proposal 2 options', () => {
    const setup = builtInSetup();
    dividendAndTax(setup);
    setup.file(setup.xtb, [
      {
        bank_description: 'Sale',
        original_amount: 20,
        original_currency: 'USD',
        date: '2026-03-08',
        bank_asset: 'AAPL',
        account_number: '33334444',
      },
    ]);
    expect(setup.shown('Tax')).toEqual(['2 options', 'choice']);

    ruleOf(setup, {
      name: 'Dividends',
      conditions: [{ field: 'description', operator: 'is', values: ['Dividend'] }],
      results: [{ action: 'create', table: 'dividends' }],
    });

    expect(setup.shown('Tax')).toEqual(['Tax of Dividend', 'sure']);
  });

  it('an uncertain exact target hidden by a certain close one does not hide it: the certain close target is the proposal', () => {
    const setup = builtInSetup();
    setup.file(setup.xtb, [
      {
        bank_description: 'Dividend',
        original_amount: 10,
        original_currency: 'USD',
        date: '2026-03-07',
        bank_asset: 'AAPL',
        account_number: '33334444',
      },
      {
        bank_description: 'Sale',
        original_amount: 20,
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
    ruleOf(setup, {
      name: 'Dividends',
      conditions: [{ field: 'description', operator: 'is', values: ['Dividend'] }],
      results: [{ action: 'create', table: 'dividends' }],
    });

    expect(setup.shown('Tax')).toEqual(['Tax of Dividend', 'suggestion']);
  });
});

/** `-500.00 EUR Transfer` of Black on 3 Mar, and the money in `amount` of Card of Privat `days` later. */
function transferOf(setup: Setup, amount = 500, days = 1) {
  setup.file(setup.mono, [{ bank_description: 'Transfer', original_amount: -500 }]);
  setup.file(setup.privat, [
    {
      bank_description: 'In',
      original_amount: amount,
      date: `2026-03-${String(3 + days).padStart(2, '0')}`,
      account_number: '11112222',
    },
  ]);
}

/** A rule of the user of the transaction `Transfer`: by default Transfer, Suggestion, at priority 0. */
function transferRule(setup: Setup, values: Record<string, unknown> = {}) {
  return ruleOf(setup, {
    name: 'Transfers out',
    conditions: [{ field: 'description', operator: 'is', values: ['Transfer'] }],
    results: [{ action: 'create', table: 'transfers', transfer_type: 'transfer' }],
    level: 'suggestion',
    priority: 0,
    ...values,
  });
}

/** The built-in rule of a kind. */
function builtInOf({ services }: Setup, kind: string) {
  const rule = services.rules.list({ kind: ['builtin'] }).items.find((each) => each.kind === kind);
  if (!rule) throw new Error(`No built-in rule ${kind}`);
  return rule;
}

describe('ProposalService: built-in rules, priority', () => {
  it('a rule of the user that gives an expense, of a higher priority, covers an exact match of a built-in rule, and one of a lower priority is covered by it', () => {
    const setup = builtInSetup();
    transferOf(setup);
    const rule = transferRule(setup, {
      results: [{ action: 'create', table: 'expenses', category_id: setup.groceries.id }],
      priority: 90,
    });
    expect(setup.shown('Transfer')).toEqual(['Expense · Groceries', 'suggestion']);

    unwrap(setup.services.rules.update(rule.id, { priority: 10 }));
    expect(setup.shown('Transfer')).toEqual(['Transfer to Privat Card', 'sure']);
  });

  it('a built-in rule and a rule of the user that gives an expense, of one priority, give Several matches, a Conflict', () => {
    const setup = builtInSetup();
    transferOf(setup);
    transferRule(setup, {
      results: [{ action: 'create', table: 'expenses', category_id: setup.groceries.id }],
      priority: 80,
    });

    expect(setup.shown('Transfer')).toEqual(['Several matches', 'conflict']);
  });

  it('a close match does not count for a transaction with a Sure candidate of a lower priority, of a rule of the user that takes no target or of a built-in rule', () => {
    const custom = builtInSetup();
    transferOf(custom, 495);
    transferRule(custom, {
      results: [{ action: 'create', table: 'expenses', category_id: custom.groceries.id }],
      level: 'sure',
    });
    expect(custom.shown('Transfer')).toEqual(['Expense · Groceries', 'sure']);

    const builtIn = builtInSetup();
    builtIn.file(builtIn.xtb, [
      {
        bank_description: 'Dividend',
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
    builtIn.file(builtIn.mono, [
      {
        bank_description: 'Deposit',
        original_amount: 1.48,
        original_currency: 'USD',
        date: '2026-03-09',
        account_number: '26205678',
      },
    ]);
    unwrap(builtIn.services.rules.update(builtInOf(builtIn, 'tax').id, { priority: 10 }));
    expect(builtIn.shown('Tax')).toEqual(['Tax of income, 8 Mar', 'sure']);
  });

  it('a close match counts against a Suggestion and a Choice of the rules of the user, by the priority', () => {
    const setup = builtInSetup();
    transferOf(setup, 495);
    const rule = transferRule(setup, {
      results: [{ action: 'create', table: 'expenses', category_id: setup.groceries.id }],
    });
    expect(setup.shown('Transfer')).toEqual(['Transfer to Privat Card', 'suggestion']);

    unwrap(
      setup.services.rules.update(rule.id, {
        results: [{ action: 'create', table: 'expenses', category_id: setup.groceries.id }, { action: 'ignore' }],
      }),
    );
    expect(setup.shown('Transfer')).toEqual(['Transfer to Privat Card', 'suggestion']);
  });

  it('a rule of the user that gives Transfer takes the one target of Opposite side of transfer: an exact target is Sure, a close one is of the level of the rule, and a contested one is a Suggestion', () => {
    const exact = builtInSetup();
    transferOf(exact);
    transferRule(exact);
    expect(exact.proposalOf('Transfer')).toMatchObject({
      label: 'Transfer to Privat Card',
      level: 'sure',
      matches: [
        {
          label: 'Transfer to Privat Card',
          table: 'transfers',
          record: { type: 'transfer' },
          target: { id: exact.tx('In') },
        },
      ],
    });

    const close = builtInSetup();
    transferOf(close, 495);
    transferRule(close, { level: 'sure' });
    expect(close.shown('Transfer')).toEqual(['Transfer to Privat Card', 'sure']);
    const suggested = builtInSetup();
    transferOf(suggested, 495);
    transferRule(suggested);
    expect(suggested.shown('Transfer')).toEqual(['Transfer to Privat Card', 'suggestion']);

    const contested = builtInSetup();
    transferOf(contested);
    contested.file(contested.mono, [{ bank_description: 'Other', original_amount: -500, account_number: '26205678' }]);
    transferRule(contested, { level: 'sure' });
    expect(contested.shown('Transfer')).toEqual(['Transfer to Privat Card', 'suggestion']);
  });

  it('a rule of the user that gives Transfer with several targets gives a Choice of them', () => {
    const setup = builtInSetup();
    transferOf(setup);
    setup.file(setup.mono, [{ bank_description: 'Main in', original_amount: 500, account_number: '26205678' }]);

    transferRule(setup, { level: 'sure' });

    expect(setup.proposalOf('Transfer')).toMatchObject({
      label: '2 options',
      level: 'choice',
      matches: [
        { target: { id: setup.tx('In') }, level: 'choice' },
        { target: { id: setup.tx('Main in') }, level: 'choice' },
      ],
    });
  });

  it('a rule of the user that gives Transfer of a higher priority than Opposite side of transfer still takes its target', () => {
    const setup = builtInSetup();
    transferOf(setup);

    transferRule(setup, { priority: 90 });

    expect(setup.proposalOf('Transfer')).toMatchObject({
      label: 'Transfer to Privat Card',
      level: 'sure',
      matches: [{ target: { id: setup.tx('In') } }],
    });
  });

  it('a rule of the user that gives Transfer at priority 0 with a target counts at the priority of Opposite side of transfer: a rule of priority 10 does not cover it', () => {
    const setup = builtInSetup();
    transferOf(setup);
    transferRule(setup);

    transferRule(setup, {
      name: 'Shops',
      results: [{ action: 'create', table: 'expenses', category_id: setup.groceries.id }],
      priority: 10,
    });

    expect(setup.shown('Transfer')).toEqual(['Transfer to Privat Card', 'sure']);
  });

  it('a rule of the user that gives Transfer at priority 0 without a target is covered by a rule of priority 10', () => {
    const setup = builtInSetup();
    setup.file(setup.mono, [{ bank_description: 'Transfer', original_amount: -500 }]);
    transferRule(setup);
    expect(setup.shown('Transfer')).toEqual(['Transfer', 'suggestion']);

    transferRule(setup, {
      name: 'Shops',
      results: [{ action: 'create', table: 'expenses', category_id: setup.groceries.id }],
      priority: 10,
    });

    expect(setup.shown('Transfer')).toEqual(['Expense · Groceries', 'suggestion']);
  });

  it('in a rule of several results the result Transfer becomes an option for each target, the other results stay, and the level is a Choice', () => {
    const setup = builtInSetup();
    transferOf(setup);
    setup.file(setup.mono, [{ bank_description: 'Main in', original_amount: 500, account_number: '26205678' }]);

    transferRule(setup, {
      results: [
        { action: 'create', table: 'expenses', category_id: setup.groceries.id },
        { action: 'create', table: 'transfers', transfer_type: 'transfer' },
      ],
    });

    expect(setup.proposalOf('Transfer')).toMatchObject({
      label: '3 options',
      level: 'choice',
      matches: [
        { label: 'Expense · Groceries', level: 'choice' },
        { label: 'Transfer to Privat Card', level: 'choice', target: { id: setup.tx('In') } },
        { label: 'Transfer to Monobank Main', level: 'choice', target: { id: setup.tx('Main in') } },
      ],
    });
  });

  it('with Opposite side of transfer disabled, the rule gives Transfer, one side', () => {
    const setup = builtInSetup();
    transferOf(setup);
    transferRule(setup);

    unwrap(setup.services.rules.update(builtInOf(setup, 'transfer').id, { enabled: false }));

    expect(setup.proposalOf('Transfer')).toMatchObject({
      label: 'Transfer',
      level: 'suggestion',
      matches: [{ label: 'Transfer' }],
    });
    expect(setup.proposalOf('Transfer')?.matches[0].target).toBeUndefined();
  });

  it('a rule of the user that gives Commission takes the one target of Commission of transaction: the match is the commission of the result linked to the target, Sure with an exact target, of the level of the rule with a close one', () => {
    const setup = builtInSetup();
    tradeAndFee(setup);
    const fees = ruleOf(setup, {
      name: 'Fees',
      conditions: [{ field: 'description', operator: 'is', values: ['Fee'] }],
      results: [{ action: 'create', table: 'commissions', commission_type: 'broker' }],
      level: 'suggestion',
    });
    expect(setup.proposalOf('Fee')).toMatchObject({
      label: 'Commission · broker of operation, 7 Mar',
      level: 'sure',
      matches: [{ table: 'commissions', record: { type: 'broker' }, target: { id: setup.tx('Trade') } }],
    });

    const close = builtInSetup();
    tradeAndFee(close, { bank_commission_amount: '' });
    unwrap(
      close.services.rules.update(builtInOf(close, 'commission').id, {
        conditions: [{ field: 'institution', operator: 'is one of', values: [close.xtb.id] }],
      }),
    );
    ruleOf(close, {
      name: 'Fees',
      conditions: [{ field: 'description', operator: 'is', values: ['Fee'] }],
      results: [{ action: 'create', table: 'commissions', commission_type: 'broker' }],
      level: 'suggestion',
    });
    expect(close.shown('Fee')).toEqual(['Commission · broker of operation, 7 Mar', 'suggestion']);
    void fees;
  });

  it('a rule of the user that gives Tax takes the target of Tax withheld of income, with the type and the base of the result', () => {
    const setup = builtInSetup();
    dividendAndTax(setup);
    recordOf(setup, setup.tx('Dividend'), 'incomes', { category_id: setup.salary.id });

    ruleOf(setup, {
      name: 'Dividend tax',
      conditions: [{ field: 'description', operator: 'is', values: ['Tax'] }],
      results: [{ action: 'create', table: 'taxes', tax_type: 'tax', tax_base: 'dividends' }],
    });

    expect(setup.proposalOf('Tax')).toMatchObject({
      label: 'Tax · tax, dividends of Income · Salary',
      level: 'sure',
      matches: [{ table: 'taxes', record: { type: 'tax', base: 'dividends' }, target: { id: setup.tx('Dividend') } }],
    });
  });

  it('a rule of the user that gives Commission or Tax at priority 0 with a target counts at the priority of its built-in rule, one of a higher priority still takes the target, and several targets give a Choice of them', () => {
    const setup = builtInSetup();
    tradeAndFee(setup);
    const fees = ruleOf(setup, {
      name: 'Fees',
      conditions: [{ field: 'description', operator: 'is', values: ['Fee'] }],
      results: [{ action: 'create', table: 'commissions', commission_type: 'broker' }],
      level: 'suggestion',
    });
    ruleOf(setup, {
      name: 'Shop',
      conditions: [{ field: 'description', operator: 'is', values: ['Fee'] }],
      priority: 10,
      level: 'suggestion',
    });
    expect(setup.shown('Fee')).toEqual(['Commission · broker of operation, 7 Mar', 'sure']);

    unwrap(setup.services.rules.update(fees.id, { priority: 95 }));
    expect(setup.proposalOf('Fee')?.matches.map((match) => match.target?.id)).toEqual([setup.tx('Trade')]);

    setup.file(setup.xtb, [
      {
        bank_description: 'Second trade',
        original_amount: -300,
        bank_commission_amount: 2,
        original_currency: 'USD',
        date: '2026-03-07',
        account_number: '33334444',
      },
    ]);
    expect(setup.shown('Fee')).toEqual(['2 options', 'choice']);
  });

  it('in a rule of several results the result Commission becomes an option for each target, and the other results stay', () => {
    const setup = builtInSetup();
    tradeAndFee(setup);

    ruleOf(setup, {
      name: 'Fees',
      conditions: [{ field: 'description', operator: 'is', values: ['Fee'] }],
      results: [{ action: 'ignore' }, { action: 'create', table: 'commissions', commission_type: 'broker' }],
    });

    expect(setup.proposalOf('Fee')).toMatchObject({
      label: '2 options',
      level: 'choice',
      matches: [
        { label: 'Ignore' },
        { label: 'Commission · broker of operation, 7 Mar', target: { id: setup.tx('Trade') } },
      ],
    });
  });

  it('a result takes the target of its own built-in rule only: Commission with a target of Tax withheld of income, and Tax with a target of Commission of transaction, count by the priority', () => {
    const tax = builtInSetup();
    dividendAndTax(tax);
    ruleOf(tax, {
      name: 'Fees',
      conditions: [{ field: 'description', operator: 'is', values: ['Tax'] }],
      results: [{ action: 'create', table: 'commissions', commission_type: 'broker' }],
    });
    expect(tax.shown('Tax')).toEqual(['Tax of income, 8 Mar', 'sure']);

    const fee = builtInSetup();
    tradeAndFee(fee);
    ruleOf(fee, {
      name: 'Taxes',
      conditions: [{ field: 'description', operator: 'is', values: ['Fee'] }],
      results: [{ action: 'create', table: 'taxes', tax_type: 'tax' }],
      priority: 80,
    });
    expect(fee.shown('Fee')).toEqual(['Several matches', 'conflict']);
  });

  it('a rule that gives Commission or Tax without a target, or with its built-in rule disabled, gives the fee linked to nothing at the priority of the rule', () => {
    const setup = builtInSetup();
    setup.file(setup.xtb, [
      {
        bank_description: 'Fee',
        original_amount: -2,
        original_currency: 'USD',
        date: '2026-03-07',
        account_number: '33334444',
      },
    ]);
    ruleOf(setup, {
      name: 'Fees',
      conditions: [{ field: 'description', operator: 'is', values: ['Fee'] }],
      results: [{ action: 'create', table: 'commissions', commission_type: 'broker' }],
    });
    expect(setup.proposalOf('Fee')).toMatchObject({
      label: 'Commission · broker',
      matches: [{ record: { type: 'broker' } }],
    });
    expect(setup.proposalOf('Fee')?.matches[0].target).toBeUndefined();

    const disabled = builtInSetup();
    tradeAndFee(disabled);
    ruleOf(disabled, {
      name: 'Fees',
      conditions: [{ field: 'description', operator: 'is', values: ['Fee'] }],
      results: [{ action: 'create', table: 'commissions', commission_type: 'broker' }],
    });
    unwrap(disabled.services.rules.update(builtInOf(disabled, 'commission').id, { enabled: false }));
    expect(disabled.shown('Fee')).toEqual(['Commission · broker', 'sure']);
  });

  it('a commission and a tax of a rule that took the target are labelled Commission · broker of Investment, Tax · tax, dividends of Dividend, and Commission · broker of operation with its date', () => {
    const investment = builtInSetup();
    tradeAndFee(investment, { bank_asset: 'AAPL', bank_quantity: 5 });
    recordOf(investment, investment.tx('Trade'), 'investments');
    ruleOf(investment, {
      name: 'Fees',
      conditions: [{ field: 'description', operator: 'is', values: ['Fee'] }],
      results: [{ action: 'create', table: 'commissions', commission_type: 'broker' }],
    });
    expect(investment.shown('Fee')).toEqual(['Commission · broker of Investment', 'sure']);

    const dividend = builtInSetup();
    dividendAndTax(dividend);
    ruleOf(dividend, {
      name: 'Dividends',
      conditions: [{ field: 'description', operator: 'is', values: ['Dividend'] }],
      results: [{ action: 'create', table: 'dividends' }],
    });
    ruleOf(dividend, {
      name: 'Dividend tax',
      conditions: [{ field: 'description', operator: 'is', values: ['Tax'] }],
      results: [{ action: 'create', table: 'taxes', tax_type: 'tax', tax_base: 'dividends' }],
    });
    expect(dividend.shown('Tax')).toEqual(['Tax · tax, dividends of Dividend', 'sure']);

    const pending = builtInSetup();
    tradeAndFee(pending);
    ruleOf(pending, {
      name: 'Fees',
      conditions: [{ field: 'description', operator: 'is', values: ['Fee'] }],
      results: [{ action: 'create', table: 'commissions', commission_type: 'broker' }],
    });
    expect(pending.shown('Fee')).toEqual(['Commission · broker of operation, 7 Mar', 'sure']);
  });
});

describe('ProposalService: built-in rules, other', () => {
  it('a disabled built-in rule gives no candidate, and its pending and conflicts are 0', () => {
    const setup = builtInSetup();
    transferOf(setup);
    expect(builtInOf(setup, 'transfer')).toMatchObject({ pending: 2, conflicts: 0 });

    unwrap(setup.services.rules.update(builtInOf(setup, 'transfer').id, { enabled: false }));

    expect(setup.shown('Transfer')).toEqual([null, 'unmatched']);
    expect(builtInOf(setup, 'transfer')).toMatchObject({ pending: 0, conflicts: 0 });
  });

  it('the conditions of Opposite side of transfer are checked on both transactions, and those of another built-in rule on the pending one only', () => {
    const setup = builtInSetup();
    transferOf(setup);

    unwrap(
      setup.services.rules.update(builtInOf(setup, 'transfer').id, {
        conditions: [{ field: 'institution', operator: 'is one of', values: [setup.mono.id] }],
      }),
    );

    expect(setup.shown('Transfer')).toEqual([null, 'unmatched']);
    expect(setup.shown('In')).toEqual([null, 'unmatched']);

    const fees = builtInSetup();
    tradeAndFee(fees);
    unwrap(
      fees.services.rules.update(builtInOf(fees, 'commission').id, {
        conditions: [{ field: 'description', operator: 'is', values: ['Fee'] }],
      }),
    );
    expect(fees.proposalOf('Fee')?.matches[0].target?.id).toBe(fees.tx('Trade'));
  });

  it('a changed limit, and a changed condition, of a built-in rule gives the proposals again', () => {
    const setup = builtInSetup();
    transferOf(setup, 500, 4);
    expect(setup.shown('Transfer')).toEqual(['Transfer to Privat Card', 'suggestion']);

    unwrap(setup.services.rules.update(builtInOf(setup, 'transfer').id, { exact_days: 4 }));
    expect(setup.shown('Transfer')).toEqual(['Transfer to Privat Card', 'sure']);

    unwrap(
      setup.services.rules.update(builtInOf(setup, 'transfer').id, {
        conditions: [{ field: 'amount', operator: 'is not between', values: [-600, -400] }],
      }),
    );
    expect(setup.shown('Transfer')).toEqual([null, 'unmatched']);
    expect(setup.shown('In')).toEqual([null, 'unmatched']);

    unwrap(setup.services.rules.update(builtInOf(setup, 'transfer').id, { conditions: [] }));
    expect(setup.shown('In')).toEqual(['Transfer from Monobank Black', 'sure']);
  });

  it('the undo of an import that wrote a target removes the proposal of the other transaction', () => {
    const setup = builtInSetup();
    setup.file(setup.mono, [{ bank_description: 'Transfer', original_amount: -500 }]);
    const imported = setup.file(setup.privat, [
      { bank_description: 'In', original_amount: 500, account_number: '11112222' },
    ]);
    expect(setup.shown('Transfer')).toEqual(['Transfer to Privat Card', 'sure']);

    unwrap(setup.services.statementImports.batchDelete([imported.statement_import_id ?? 0]));

    expect(setup.shown('Transfer')).toEqual([null, 'unmatched']);
  });

  it('the undo of an import that wrote an exact target gives the other transaction its close target back', () => {
    const setup = builtInSetup();
    transferOf(setup, 495);
    const imported = setup.file(setup.mono, [
      { bank_description: 'Main in', original_amount: 500, account_number: '26205678' },
    ]);
    expect(setup.proposalOf('Transfer')?.matches.map((match) => match.target?.id)).toEqual([setup.tx('Main in')]);

    unwrap(setup.services.statementImports.batchDelete([imported.statement_import_id ?? 0]));

    expect(setup.proposalOf('Transfer')?.matches.map((match) => [match.target?.id, match.level])).toEqual([
      [setup.tx('In'), 'suggestion'],
    ]);
  });

  it('an ignored transaction has no proposal and is no target, and restored it has both again', () => {
    const setup = builtInSetup();
    transferOf(setup);

    unwrap(setup.services.transactions.ignore([setup.tx('In')]));
    expect(setup.proposalOf('In')).toBeNull();
    expect(setup.shown('Transfer')).toEqual([null, 'unmatched']);

    setup.services.transactions.restore([setup.tx('In')]);
    expect(setup.shown('In')).toEqual(['Transfer from Monobank Black', 'sure']);
    expect(setup.shown('Transfer')).toEqual(['Transfer to Privat Card', 'sure']);
  });

  it('of gives a match of a built-in rule with its key, level, target, the lines of its reason, and Built-in: with the name of the rule; a match that took the target of a rule of the user names both rules', () => {
    const setup = builtInSetup();
    transferOf(setup);
    const transfer = builtInOf(setup, 'transfer');
    unwrap(
      setup.services.rules.update(transfer.id, {
        conditions: [{ field: 'currency', operator: 'is one of', values: ['EUR'] }],
      }),
    );

    expect(setup.proposalOf('Transfer')?.matches).toEqual([
      {
        key: `builtin|${transfer.id}|${setup.tx('In')}`,
        action: 'create',
        table: 'transfers',
        label: 'Transfer to Privat Card',
        level: 'sure',
        record: {},
        linked: 'transfer',
        target: expect.objectContaining({
          id: setup.tx('In'),
          original_amount: 500,
          account: expect.any(String) as string,
          status: 'pending',
          record: null,
        }) as unknown,
        rules: [
          {
            id: transfer.id,
            name: 'Built-in: Opposite side of transfer',
            lines: ['Same amount 1 day later', 'Currency is one of "EUR"'],
          },
        ],
      },
    ]);

    const rule = transferRule(setup);
    expect(setup.proposalOf('Transfer')?.matches[0].rules).toEqual([
      { id: rule.id, name: 'Transfers out', lines: ['Description is "Transfer"'] },
      {
        id: transfer.id,
        name: 'Built-in: Opposite side of transfer',
        lines: ['Same amount 1 day later', 'Currency is one of "EUR"'],
      },
    ]);
  });

  it('the filter proposal keeps transfers and refunds, a match of Commission of transaction is of commissions, and one of Tax withheld of income of taxes', () => {
    const setup = builtInSetup();
    transferOf(setup);
    purchaseAndRefund(setup);
    tradeAndFee(setup);
    dividendAndTax(setup);
    const of = (kind: 'transfers' | 'refunds' | 'commissions' | 'taxes') =>
      setup.services.transactions
        .list({ proposal: [kind], size: 100 })
        .items.map((row) => row.bank_description)
        .sort();

    expect(of('transfers')).toEqual(['In', 'Transfer']);
    expect(of('refunds')).toEqual(['Return SILPO 123']);
    expect(of('commissions')).toEqual(['Fee']);
    expect(of('taxes')).toEqual(['Tax']);
  });

  it('pending and conflicts of a built-in rule count the transactions whose target counts, a transaction with two targets once', () => {
    const setup = builtInSetup();
    transferOf(setup);
    setup.file(setup.mono, [{ bank_description: 'Main in', original_amount: 500, account_number: '26205678' }]);
    expect(builtInOf(setup, 'transfer')).toMatchObject({ pending: 3, conflicts: 0 });

    unwrap(setup.services.transactions.ignore([setup.tx('Main in')]));
    expect(builtInOf(setup, 'transfer')).toMatchObject({ pending: 2, conflicts: 0 });

    transferRule(setup, {
      results: [{ action: 'create', table: 'expenses', category_id: setup.groceries.id }],
      priority: 80,
    });
    expect(builtInOf(setup, 'transfer')).toMatchObject({ pending: 2, conflicts: 1 });
  });

  it('a transaction a later import changes gives the transactions that had it as a target, and its equal transfers of before, their proposals again', () => {
    const setup = builtInSetup();
    const { mono, privat, file, shown, proposalOf, tx } = setup;
    file(mono, [{ bank_description: 'Out', original_amount: -500, date: '2026-02-01' }]);
    file(privat, [
      {
        bank_description: 'In',
        original_amount: 500,
        date: '2026-02-02',
        account_number: '11112222',
        bank_transaction_id: 'T1',
      },
    ]);
    expect(shown('Out')).toEqual(['Transfer to Privat Card', 'sure']);

    file(privat, [
      {
        bank_description: 'In',
        original_amount: 300,
        date: '2026-03-14',
        account_number: '11112222',
        bank_transaction_id: 'T1',
      },
    ]);
    expect(shown('Out')).toEqual([null, 'unmatched']);

    file(mono, [
      {
        bank_description: 'First',
        original_amount: -200,
        date: '2026-03-05',
        time: '09:00:00',
        bank_transaction_id: 'F1',
      },
      { bank_description: 'Second', original_amount: -200, date: '2026-03-05', time: '10:00:00' },
    ]);
    file(privat, [
      { bank_description: 'Received', original_amount: 200, date: '2026-03-05', account_number: '11112222' },
    ]);
    expect(shown('Second')).toEqual([null, 'unmatched']);

    file(mono, [
      {
        bank_description: 'First',
        original_amount: -150,
        date: '2026-03-05',
        time: '09:00:00',
        bank_transaction_id: 'F1',
      },
    ]);
    expect(proposalOf('Second')?.matches.map((match) => match.target?.id)).toEqual([tx('Received')]);
  });
});
