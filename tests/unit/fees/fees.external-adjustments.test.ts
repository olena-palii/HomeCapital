import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { feesSetup } from './helpers';

describe('FeeService.externalAdjustments', () => {
  it('of incomes sums the External commissions and taxes linked to each, converted at their own dates', () => {
    const { services, income, commission, tax } = feesSetup();
    unwrap(services.rates.create({ date: '2026-03-10', from_currency: 'USD', to_currency: 'EUR', rate: 0.9 }));
    unwrap(services.rates.create({ date: '2026-03-12', from_currency: 'USD', to_currency: 'EUR', rate: 0.8 }));
    const paid = income({ original_amount: 1000 });
    const plain = income({ original_amount: 500 });
    commission({ original_amount: 10, original_currency: 'USD', external: true, income_id: paid.id });
    tax({ date: '2026-03-12', original_amount: 20, original_currency: 'USD', external: true, income_id: paid.id });
    tax({ original_amount: 5, external: true, income_id: paid.id });
    const result = services.fees.externalAdjustments('incomes', [paid.id, plain.id], 'EUR');
    expect([...result.adjustments]).toEqual([[paid.id, 30]]);
    expect(result.unconverted).toEqual({ count: 0, currencies: [] });
  });

  it('an External fee below zero, a fee on an account, and a fee of another record are not in an adjustment', () => {
    const { services, black, income, commission, tax } = feesSetup();
    const paid = income();
    const other = income();
    const charged = commission({ original_amount: 3, external: true, income_id: paid.id });
    commission({ original_amount: -1, external: true, refund_of_id: charged.id });
    commission({ original_amount: 4, account_id: black.id, income_id: paid.id });
    tax({ original_amount: 2, account_id: black.id, income_id: paid.id });
    tax({ original_amount: 7, external: true, income_id: other.id });
    expect([...services.fees.externalAdjustments('incomes', [paid.id], 'EUR').adjustments]).toEqual([[paid.id, 3]]);
  });

  it('an External charge without a rate counts as 0 and is named in unconverted', () => {
    const { services, income, commission } = feesSetup();
    const paid = income();
    commission({ original_amount: 3, external: true, income_id: paid.id });
    commission({ original_amount: 5, original_currency: 'GBP', external: true, income_id: paid.id });
    const result = services.fees.externalAdjustments('incomes', [paid.id], 'EUR');
    expect([...result.adjustments]).toEqual([[paid.id, 3]]);
    expect(result.unconverted).toEqual({ count: 1, currencies: ['GBP'] });
  });

  it('dividends are adjusted as incomes', () => {
    const { services, dividend, tax } = feesSetup();
    const paid = dividend();
    tax({ original_amount: 15, external: true, dividend_id: paid.id });
    expect([...services.fees.externalAdjustments('dividends', [paid.id], 'EUR').adjustments]).toEqual([[paid.id, 15]]);
  });
});
