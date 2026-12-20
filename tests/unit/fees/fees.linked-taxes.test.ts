import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { feesSetup } from './helpers';

describe('FeeService.linkedTaxes and linkedCharges', () => {
  it('sums the taxes linked to each income, External or on an account, returns with their sign, converted at their own dates', () => {
    const { services, black, income, commission, tax } = feesSetup();
    unwrap(services.rates.create({ date: '2026-03-10', from_currency: 'USD', to_currency: 'EUR', rate: 0.9 }));
    unwrap(services.rates.create({ date: '2026-03-12', from_currency: 'USD', to_currency: 'EUR', rate: 0.8 }));
    const paid = income({ original_amount: 1000 });
    const other = income({ original_amount: 500 });
    const plain = income({ original_amount: 300 });
    tax({ original_amount: 10, original_currency: 'USD', external: true, income_id: paid.id });
    const kept = tax({
      date: '2026-03-12',
      original_amount: 20,
      original_currency: 'USD',
      account_id: black.id,
      income_id: paid.id,
    });
    tax({ date: '2026-03-12', original_amount: -5, refund_of_id: kept.id });
    commission({ original_amount: 7, external: true, income_id: paid.id });
    tax({ original_amount: 3, income_id: other.id });
    const result = services.fees.linkedCharges('incomes', [paid.id, plain.id], 'EUR', 'taxes');
    expect([...result.taxes]).toEqual([[paid.id, 20]]);
    expect(result.unconverted).toEqual({ count: 0, currencies: [] });
  });

  it('a linked tax without a rate counts as 0 and is named in unconverted; dividends are read as incomes', () => {
    const { services, dividend, tax } = feesSetup();
    const paid = dividend();
    tax({ original_amount: 15, dividend_id: paid.id });
    tax({ original_amount: 5, original_currency: 'GBP', dividend_id: paid.id });
    const { taxes, unconverted } = services.fees.linkedCharges('dividends', [paid.id], 'EUR', 'taxes');
    expect({ taxes, unconverted }).toEqual({
      taxes: new Map([[paid.id, 15]]),
      unconverted: { count: 1, currencies: ['GBP'] },
    });
  });

  it('linkedCharges gives the External adjustments and the linked taxes in one read, a fee without a rate named once', () => {
    const { services, income, commission, tax } = feesSetup();
    const paid = income({ original_amount: 1000 });
    commission({ original_amount: 4, external: true, income_id: paid.id });
    tax({ original_amount: 20, external: true, income_id: paid.id });
    tax({ original_amount: 6, income_id: paid.id });
    tax({ original_amount: 30, original_currency: 'GBP', external: true, income_id: paid.id });
    const result = services.fees.linkedCharges('incomes', [paid.id], 'EUR');
    expect([...result.adjustments]).toEqual([[paid.id, 24]]);
    expect([...result.taxes]).toEqual([[paid.id, 26]]);
    expect(result.unconverted).toEqual({ count: 1, currencies: ['GBP'] });
    expect(services.fees.externalAdjustments('incomes', [paid.id], 'EUR').unconverted.count).toBe(1);
    expect(services.fees.linkedCharges('incomes', [paid.id], 'EUR', 'taxes').unconverted.count).toBe(1);
  });

  it('linkedCharges names, by record, the original currency of every fee linked to it without a rate, an External tax once', () => {
    const { services, income, commission, tax } = feesSetup();
    const paid = income({ original_amount: 1000 });
    const other = income({ original_amount: 500 });
    const plain = income({ original_amount: 300 });
    commission({ original_amount: 4, original_currency: 'GBP', external: true, income_id: paid.id });
    tax({ original_amount: 30, original_currency: 'GBP', external: true, income_id: paid.id });
    tax({ original_amount: 6, original_currency: 'CHF', income_id: other.id });
    tax({ original_amount: 2, income_id: plain.id });
    const result = services.fees.linkedCharges('incomes', [paid.id, other.id, plain.id], 'EUR');
    expect(result.unconverted_by).toEqual(
      new Map([
        [paid.id, ['GBP', 'GBP']],
        [other.id, ['CHF']],
      ]),
    );
    expect(result.unconverted.count).toBe(3);
  });
});
