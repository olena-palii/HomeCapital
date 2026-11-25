import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newInvestmentServices, addInvestment, addUsdRate, ibkrId } from './helpers';

describe('InvestmentService', () => {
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

  it('computes the proceeds, ignores the original amount sent, and computes them again on a new quantity or price', () => {
    const services = newInvestmentServices();
    const created = addInvestment(services, { original_amount: 5 });
    expect(created.original_amount).toBe(1711.44);

    expect(unwrap(services.investments.update(created.id, { quantity: 10, original_amount: 5 })).original_amount).toBe(
      1426.2,
    );
    expect(unwrap(services.investments.update(created.id, { price: 100 })).original_amount).toBe(1000);
    expect(unwrap(services.investments.update(created.id, { description: 'Monthly' })).original_amount).toBe(1000);
    expect(services.investments.get(created.id)?.original_amount).toBe(1000);
  });

  it('takes a quantity greater than 0, a price of 0 or greater, up to 6 decimals, and the operation buy or sell', () => {
    const services = newInvestmentServices();
    const base = {
      date: '2026-03-10',
      broker_id: ibkrId(services),
      stock: 'VT',
      operation: 'sell',
      quantity: 0.000001,
      price: 0,
      original_currency: 'USD',
    };
    expect(unwrap(services.investments.create(base))).toMatchObject({ operation: 'sell', original_amount: 0 });
    expect(services.investments.create({ ...base, quantity: 0 })).toMatchObject({
      ok: false,
      issues: [{ field: 'quantity', message: 'Quantity must be greater than 0' }],
    });
    expect(services.investments.create({ ...base, price: -1 })).toMatchObject({
      ok: false,
      issues: [{ field: 'price', message: 'Price must be 0 or greater' }],
    });
    expect(services.investments.create({ ...base, quantity: 1.0000001 })).toMatchObject({
      ok: false,
      issues: [{ field: 'quantity', message: 'Quantity must have 6 decimals or less' }],
    });
    expect(services.investments.create({ ...base, price: 0.1234567 })).toMatchObject({
      ok: false,
      issues: [{ field: 'price', message: 'Price must have 6 decimals or less' }],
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
        price: 1,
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
    for (const patch of [{ quantity: 1 }, { price: 1 }, { stock_id: 1 }])
      expect(services.investments.batchUpdate(ids, patch)).toMatchObject({
        ok: false,
        issues: [{ message: `Batch update is not supported for ${Object.keys(patch)[0]} field` }],
      });
  });
});
