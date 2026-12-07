import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newInvestmentServices, addInvestment, addUsdRate, ibkrId } from './helpers';

describe('InvestmentService', () => {
  it('an investment keeps the amount it was created with, and answers the price worked out of it', () => {
    const services = newInvestmentServices();

    const created = unwrap(
      services.investments.create({
        date: '2026-03-10',
        broker_id: ibkrId(services),
        stock: 'VT',
        operation: 'sell',
        quantity: 2,
        original_amount: 301.5,
        original_currency: 'USD',
      }),
    );

    expect(created).toMatchObject({ quantity: 2, original_amount: 301.5, price: 150.75 });
    expect(services.investments.get(created.id)).toMatchObject({ quantity: 2, original_amount: 301.5, price: 150.75 });
  });

  it('the price of 1000 for 7.3 is answered with six decimals', () => {
    const services = newInvestmentServices();

    const created = addInvestment(services, { quantity: 7.3, original_amount: 1000 });

    expect(created.price).toBe(136.986301);
    expect(services.investments.get(created.id)).toMatchObject({ original_amount: 1000, price: 136.986301 });
  });

  it('a price sent on create and on update is ignored', () => {
    const services = newInvestmentServices();

    const created = addInvestment(services, { quantity: 2, original_amount: 300, price: 5 });
    const updated = unwrap(services.investments.update(created.id, { price: 7, description: 'Monthly' }));

    expect(created).toMatchObject({ original_amount: 300, price: 150 });
    expect(updated).toMatchObject({ original_amount: 300, price: 150, description: 'Monthly' });
  });

  it('an update of the quantity keeps the amount, and the price follows', () => {
    const services = newInvestmentServices();
    const created = addInvestment(services, { quantity: 7.3, original_amount: 1000 });

    const updated = unwrap(services.investments.update(created.id, { quantity: 73 }));

    expect(updated).toMatchObject({ quantity: 73, original_amount: 1000, price: 13.69863 });
    expect(services.investments.get(created.id)).toMatchObject({ original_amount: 1000, price: 13.69863 });
  });

  it('an investment without an amount is refused, and an amount of zero is taken', () => {
    const services = newInvestmentServices();
    const input = {
      date: '2026-03-10',
      broker_id: ibkrId(services),
      stock: 'VT',
      operation: 'buy',
      quantity: 1,
      original_currency: 'USD',
    };

    expect(services.investments.create(input)).toMatchObject({
      ok: false,
      issues: [{ field: 'original_amount', message: 'Original amount is required' }],
    });
    expect(unwrap(services.investments.create({ ...input, original_amount: 0 }))).toMatchObject({
      original_amount: 0,
      price: 0,
    });
  });

  it('creates a buy of 12 VT at 142.62 USD and lists it with the ticker of its stock', () => {
    const services = newInvestmentServices();
    addUsdRate(services);

    const created = addInvestment(services);

    expect(created).toMatchObject({ stock: 'VT', operation: 'buy', quantity: 12, price: 142.62 });
    expect(services.investments.get(created.id)).toMatchObject({ stock: 'VT', quantity: 12 });
    expect(services.investments.list().items[0]).toMatchObject({ stock: 'VT', broker: 'IBKR' });
    expect(services.investments.list({ currency: 'EUR' }).items[0]).toMatchObject({
      stock: 'VT',
      broker: 'IBKR',
      amount: 855.72,
      currency: 'EUR',
    });
  });

  it('takes a quantity greater than 0 with up to 6 decimals, and the operation buy or sell', () => {
    const services = newInvestmentServices();
    const base = {
      date: '2026-03-10',
      broker_id: ibkrId(services),
      stock: 'VT',
      operation: 'sell',
      quantity: 0.000001,
      original_amount: 1,
      original_currency: 'USD',
    };
    expect(unwrap(services.investments.create(base))).toMatchObject({ operation: 'sell', quantity: 0.000001 });
    expect(services.investments.create({ ...base, quantity: 0 })).toMatchObject({
      ok: false,
      issues: [{ field: 'quantity', message: 'Quantity must be greater than 0' }],
    });
    expect(services.investments.create({ ...base, quantity: 1.0000001 })).toMatchObject({
      ok: false,
      issues: [{ field: 'quantity', message: 'Quantity must have 6 decimals or less' }],
    });
    expect(services.investments.create({ ...base, operation: 'hold' })).toMatchObject({
      ok: false,
      issues: [{ field: 'operation', message: 'Invalid operation: hold. Expected format: buy | sell' }],
    });
  });

  it('rejects an institution that is not a broker', () => {
    const services = newInvestmentServices();
    const bank = unwrap(services.institutions.create({ name: 'Monobank', kind: 'bank' }));

    expect(
      services.investments.create({
        date: '2026-03-10',
        broker_id: bank.id,
        stock: 'VT',
        operation: 'buy',
        quantity: 1,
        original_amount: 1,
        original_currency: 'USD',
      }),
    ).toMatchObject({ ok: false, issues: [{ field: 'broker_id', message: 'Broker must be a broker' }] });
    const stored = addInvestment(services);
    expect(unwrap(services.investments.batchUpdate([stored.id], { operation: 'sell' })).updated).toBe(1);
    expect(services.investments.batchUpdate([stored.id], { broker_id: bank.id }).ok).toBe(false);
  });

  it('batch update changes date, broker, operation, original currency, and description, and no other field', () => {
    const services = newInvestmentServices();
    const other = unwrap(services.institutions.create({ name: 'Freedom Finance', code: 'FF', kind: 'broker' }));
    const ids = [addInvestment(services).id, addInvestment(services, { stock: 'BNDX' }).id];

    unwrap(
      services.investments.batchUpdate(ids, {
        date: '2026-02-01',
        broker_id: other.id,
        operation: 'sell',
        original_currency: 'EUR',
        description: 'Moved',
      }),
    );

    expect(services.investments.list().items).toMatchObject([
      { date: '2026-02-01', broker_id: other.id, operation: 'sell', original_currency: 'EUR', description: 'Moved' },
      { date: '2026-02-01', broker_id: other.id, operation: 'sell', original_currency: 'EUR', description: 'Moved' },
    ]);
    for (const patch of [{ quantity: 1 }, { original_amount: 1 }, { stock_id: 1 }])
      expect(services.investments.batchUpdate(ids, patch)).toMatchObject({
        ok: false,
        issues: [{ message: `Batch update is not supported for ${Object.keys(patch)[0]} field` }],
      });
  });
});
