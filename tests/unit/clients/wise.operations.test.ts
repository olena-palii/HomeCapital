import { describe, it, expect } from 'vitest';
import { operationsOf } from '@services/clients/banks/wise';
import type { WiseActivity } from '@services/clients/banks/wise';

const CREATED = '2026-03-05T15:11:48.000Z';
const SECONDS = Date.parse(CREATED) / 1000;

const activity = (over: Partial<WiseActivity> = {}): WiseActivity => ({
  id: 'act-1',
  type: 'CARD_PAYMENT',
  resource: { type: 'CARD_TRANSACTION', id: '4744825945' },
  title: '<strong>Alza</strong>',
  description: '',
  primaryAmount: '218 CZK',
  secondaryAmount: '',
  status: 'COMPLETED',
  createdOn: CREATED,
  updatedOn: CREATED,
  ...over,
});

describe('operationsOf', () => {
  it('operationsOf gives the time of an activity in whole seconds', () => {
    const { operations } = operationsOf(activity({ createdOn: '2026-03-05T15:11:48.731Z' }));
    expect(operations.map((operation) => operation.time)).toEqual([SECONDS]);
  });

  it('operationsOf gives one operation out for a card payment with one amount', () => {
    expect(operationsOf(activity())).toEqual({
      operations: [
        {
          id: 'CARD_TRANSACTION-4744825945',
          time: SECONDS,
          amount: -218,
          currency: 'CZK',
          description: 'Alza',
          pending: false,
          status: 'COMPLETED',
          direction: 'OUT',
          type: 'CARD_PAYMENT',
          comment: null,
          mcc: null,
          purchase: null,
          commission: null,
          balance_after: null,
          counterparty: null,
          counterparty_account: null,
        },
      ],
      unread: 0,
    });
  });

  it('a card payment in a foreign currency is the second amount out with the first as its purchase, also when both currencies are balances', () => {
    const abroad = operationsOf(activity({ primaryAmount: '15.70 CHF', secondaryAmount: '419.67 CZK' }));
    expect(abroad.operations).toHaveLength(1);
    expect(abroad.operations[0]).toMatchObject({
      amount: -419.67,
      currency: 'CZK',
      direction: 'OUT',
      purchase: { amount: -15.7, currency: 'CHF' },
    });
    const balances = operationsOf(activity({ primaryAmount: '449.10 UAH', secondaryAmount: '224.20 CZK' }));
    expect(balances.operations[0]).toMatchObject({
      amount: -224.2,
      currency: 'CZK',
      purchase: { amount: -449.1, currency: 'UAH' },
    });
  });

  it('money in is the first amount above zero with the direction IN', () => {
    const cases: [Partial<WiseActivity>, number, string, string | null][] = [
      [
        { type: 'BALANCE_CASHBACK', title: 'Cashback', primaryAmount: '<positive>+ 3.09 EUR</positive>' },
        3.09,
        'EUR',
        null,
      ],
      [
        { title: 'Top-up', description: 'Refunded', primaryAmount: '<positive>+ 319 CZK</positive>' },
        319,
        'CZK',
        'Refunded',
      ],
      [
        {
          type: 'TRANSFER',
          title: '<strong>Ivan</strong>',
          primaryAmount: '<positive>+ 10,993.89 USD</positive>',
          secondaryAmount: '11,000 USD',
        },
        10993.89,
        'USD',
        null,
      ],
    ];
    for (const [over, amount, currency, comment] of cases) {
      const { operations, unread } = operationsOf(activity(over));
      expect(unread).toBe(0);
      expect(operations).toHaveLength(1);
      expect(operations[0]).toMatchObject({
        amount,
        currency,
        direction: 'IN',
        comment,
        purchase: null,
        commission: null,
      });
    }
  });

  it('a transfer sent with two amounts in one currency is the larger out with the difference as its commission, whichever is larger', () => {
    const base = { type: 'TRANSFER', description: 'Sent', title: '<strong>Ivan</strong>' };
    const fee = operationsOf(activity({ ...base, primaryAmount: '2,000 USD', secondaryAmount: '2,001.13 USD' }));
    expect(fee.operations[0]).toMatchObject({
      amount: -2001.13,
      currency: 'USD',
      direction: 'OUT',
      commission: 1.13,
      purchase: null,
      comment: 'Sent',
    });
    const taken = operationsOf(activity({ ...base, primaryAmount: '49,977.84 CZK', secondaryAmount: '50,000 CZK' }));
    expect(taken.operations[0]).toMatchObject({ amount: -50000, currency: 'CZK', commission: 22.16 });
  });

  it('a transfer sent in another currency is the second amount out with the first as its purchase, and the title as its counterparty', () => {
    const { operations } = operationsOf(
      activity({
        type: 'TRANSFER',
        description: 'Sent',
        title: '<strong>Ivan P.</strong>',
        primaryAmount: '4,248.25 UAH',
        secondaryAmount: '2,000 CZK',
      }),
    );
    expect(operations[0]).toMatchObject({
      amount: -2000,
      currency: 'CZK',
      purchase: { amount: -4248.25, currency: 'UAH' },
      counterparty: 'Ivan P.',
      commission: null,
    });
  });

  it('a conversion is two operations with one id and the direction NEUTRAL: the second amount out and the first in, each with the other as its purchase', () => {
    const { operations, unread } = operationsOf(
      activity({
        type: 'INTERBALANCE',
        resource: { type: 'BALANCE_TRANSACTION', id: '6547358287' },
        title: '<strong>To CZK</strong>',
        description: 'Moved',
        primaryAmount: '14,590.01 CZK',
        secondaryAmount: '670.26 USD',
      }),
    );
    expect(unread).toBe(0);
    expect(operations).toHaveLength(2);
    expect(operations.map((o) => o.id)).toEqual(['BALANCE_TRANSACTION-6547358287', 'BALANCE_TRANSACTION-6547358287']);
    expect(operations.map((o) => o.direction)).toEqual(['NEUTRAL', 'NEUTRAL']);
    expect(operations[0]).toMatchObject({
      amount: -670.26,
      currency: 'USD',
      purchase: { amount: -14590.01, currency: 'CZK' },
      description: 'To CZK',
      type: 'INTERBALANCE',
    });
    expect(operations[1]).toMatchObject({
      amount: 14590.01,
      currency: 'CZK',
      purchase: { amount: 670.26, currency: 'USD' },
    });
  });

  it('an activity that is not completed, one without a first amount, and one of the amount 0 give nothing and are not counted', () => {
    const nothing = { operations: [], unread: 0 };
    expect(operationsOf(activity({ status: 'CANCELLED' }))).toEqual(nothing);
    expect(operationsOf(activity({ status: 'IN_PROGRESS', type: 'SOMETHING' }))).toEqual(nothing);
    expect(operationsOf(activity({ primaryAmount: '' }))).toEqual(nothing);
    expect(operationsOf(activity({ primaryAmount: '0 UAH' }))).toEqual(nothing);
  });

  it('a payment taken from several balances is the whole first amount out in its currency, with the balances in its comment', () => {
    const { operations, unread } = operationsOf(
      activity({ primaryAmount: '802 CZK', secondaryAmount: 'CZK, USD', description: 'Online' }),
    );
    expect(unread).toBe(0);
    expect(operations).toMatchObject([
      {
        id: 'CARD_TRANSACTION-4744825945',
        amount: -802,
        currency: 'CZK',
        direction: 'OUT',
        purchase: null,
        commission: null,
        comment: 'Online. Paid from CZK, USD: a statement file gives the amount of each',
      },
    ]);
    expect(
      operationsOf(activity({ primaryAmount: '802 CZK', secondaryAmount: 'CZK, USD' })).operations[0].comment,
    ).toBe('Paid from CZK, USD: a statement file gives the amount of each');
  });

  it('an activity of a type that is not known, one whose amount is not read, and a conversion in one currency give nothing and are counted as unread', () => {
    const unread = { operations: [], unread: 1 };
    expect(operationsOf(activity({ type: 'DIRECT_DEBIT' }))).toEqual(unread);
    expect(operationsOf(activity({ primaryAmount: '802 CZK', secondaryAmount: 'CZK; USD' }))).toEqual(unread);
    expect(operationsOf(activity({ primaryAmount: '100 CHF', secondaryAmount: 'EUR, USD' }))).toEqual(unread);
    expect(
      operationsOf(activity({ type: 'INTERBALANCE', primaryAmount: '100 CZK', secondaryAmount: 'CZK, USD' })),
    ).toEqual(unread);
    expect(operationsOf(activity({ primaryAmount: 'many EUR' }))).toEqual(unread);
    expect(
      operationsOf(activity({ type: 'INTERBALANCE', primaryAmount: '100 CZK', secondaryAmount: '120 CZK' })),
    ).toEqual(unread);
    expect(operationsOf(activity({ type: 'INTERBALANCE', primaryAmount: '100 CZK', secondaryAmount: '' }))).toEqual(
      unread,
    );
  });
});
