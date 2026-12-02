import { describe, it, expect } from 'vitest';
import { feesSetup } from './helpers';

const MARCH = { from: '2026-03-01', to: '2026-03-31' };

describe('FeeService.investmentFees', () => {
  it('lists the commissions with investment set dated in the period, of every type, linked or not, each with its record, institution, and account', () => {
    const { services, black, broker, investment, dividend, commission } = feesSetup();
    const trade = investment();
    const paid = dividend();
    const onTrade = commission({
      type: 'broker',
      investment: true,
      institution_id: broker.id,
      investment_id: trade.id,
    });
    const onDividend = commission({ investment: true, external: true, dividend_id: paid.id });
    const service = commission({ type: 'banking', investment: true, account_id: black.id });
    commission({ type: 'banking', account_id: black.id });
    commission({ investment: true, date: '2026-02-28' });
    const { items } = services.fees.investmentFees(MARCH, 'EUR');
    expect(items.map((item) => [item.kind, item.id, item.investment_id, item.dividend_id])).toEqual([
      ['commission', onTrade.id, trade.id, null],
      ['commission', onDividend.id, null, paid.id],
      ['commission', service.id, null, null],
    ]);
    expect(items.find((item) => item.id === onTrade.id)).toMatchObject({
      date: '2026-03-10',
      amount: 1,
      institution_id: broker.id,
      account_id: null,
      external: false,
    });
    expect(items.find((item) => item.id === onDividend.id)?.external).toBe(true);
    expect(items.find((item) => item.id === service.id)).toMatchObject({
      institution_id: black.institution_id,
      account_id: black.id,
    });
  });

  it('lists the taxes dated in the period that are linked to a dividend or to an investment, and no other tax', () => {
    const { services, broker, investment, dividend, income, transfer, tax } = feesSetup();
    const brokerAccount = services.accounts.create({ institution_id: broker.id, name: 'Main' });
    if (!brokerAccount.ok) throw new Error('account');
    const trade = investment();
    const paid = dividend({ account_id: brokerAccount.data.id });
    const onDividend = tax({ original_amount: 15, dividend_id: paid.id, account_id: brokerAccount.data.id });
    const onTrade = tax({ original_amount: 2, external: true, investment_id: trade.id });
    tax({ income_id: income().id });
    tax({ transfer_id: transfer().id });
    tax({ withheld: false });
    tax({ date: '2026-02-28', dividend_id: paid.id });
    const { items } = services.fees.investmentFees(MARCH, 'EUR');
    expect(items.map((item) => [item.kind, item.id, item.amount, item.investment_id, item.dividend_id])).toEqual([
      ['tax', onDividend.id, 15, null, paid.id],
      ['tax', onTrade.id, 2, trade.id, null],
    ]);
    expect(items[0]).toMatchObject({ institution_id: null, account_id: brokerAccount.data.id, external: false });
    expect(items[1]).toMatchObject({ account_id: null, external: true });
  });

  it('a refund and a return keep their sign, and a fee without a rate counts as 0 and is named in unconverted', () => {
    const { services, investment, dividend, commission, tax } = feesSetup();
    const trade = investment();
    const paid = dividend();
    const charged = commission({ original_amount: 4, investment: true, investment_id: trade.id });
    commission({ original_amount: -4, investment: true, refund_of_id: charged.id });
    const taken = tax({ original_amount: 15, dividend_id: paid.id });
    tax({ original_amount: -5, refund_of_id: taken.id });
    commission({ original_amount: 3, original_currency: 'GBP', investment: true });
    tax({ original_amount: 2, original_currency: 'JPY', dividend_id: paid.id });
    const result = services.fees.investmentFees(MARCH, 'EUR');
    expect(result.items.map((item) => [item.kind, item.amount])).toEqual([
      ['commission', 4],
      ['commission', -4],
      ['commission', 0],
      ['tax', 15],
      ['tax', -5],
      ['tax', 0],
    ]);
    expect(result.unconverted).toEqual({ count: 2, currencies: ['GBP', 'JPY'] });
  });

  it('each fee says its original amount and currency and whether it has a rate', () => {
    const { services, investment, commission } = feesSetup();
    const trade = investment();
    commission({ original_amount: 4, investment: true, investment_id: trade.id });
    commission({ original_amount: -3, original_currency: 'GBP', investment: true });
    expect(
      services.fees
        .investmentFees(MARCH, 'EUR')
        .items.map((item) => [item.original_amount, item.original_currency, item.converted]),
    ).toEqual([
      [4, 'EUR', true],
      [-3, 'GBP', false],
    ]);
  });
});
