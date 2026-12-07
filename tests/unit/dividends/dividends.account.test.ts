import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newDividendServices, addDividend, institutionId } from './helpers';

/** The broker IBKR with the account Main, the broker XTB with the account Trade, and Monobank with Black. */
function setup() {
  const services = newDividendServices();
  const ibkr = institutionId(services);
  const xtb = unwrap(services.institutions.create({ name: 'XTB', code: 'XTB', kind: 'broker' })).id;
  const mono = unwrap(services.institutions.create({ name: 'Monobank', kind: 'bank' })).id;
  const account = (institution_id: number, name: string, input: Record<string, unknown> = {}) =>
    unwrap(services.accounts.create({ institution_id, name, ...input }));
  const main = account(ibkr, 'Main', { account_number: '26207788' });
  const trade = account(xtb, 'Trade');
  const black = account(mono, 'Black');
  return { services, ibkr, xtb, main, trade, black };
}

const values = { date: '2026-03-10', stock: 'AAPL', original_amount: 10, original_currency: 'EUR' };
const ofBroker = {
  ok: false,
  issues: [{ field: 'account_id', message: 'Account must be an account of the broker' }],
};

describe('DividendService account', () => {
  it('a dividend added with an account and no broker takes the broker of the account', () => {
    const { services, ibkr, main, black } = setup();
    expect(unwrap(services.dividends.create({ ...values, account_id: main.id }))).toMatchObject({
      account_id: main.id,
      broker_id: ibkr,
    });
    expect(services.dividends.create({ ...values, account_id: black.id })).toMatchObject({
      ok: false,
      issues: [{ field: 'broker_id', message: 'Broker must be a broker' }],
    });
  });

  it('an account of another broker, or of a bank, is rejected', () => {
    const { services, ibkr, main, trade, black } = setup();
    expect(services.dividends.create({ ...values, broker_id: ibkr, account_id: trade.id })).toEqual(ofBroker);
    expect(services.dividends.create({ ...values, broker_id: ibkr, account_id: black.id })).toEqual(ofBroker);
    const stored = addDividend(services, { account_id: main.id });
    expect(services.dividends.update(stored.id, { account_id: trade.id })).toEqual(ofBroker);
    expect(services.dividends.batchUpdate([stored.id], { account_id: trade.id })).toEqual(ofBroker);
    expect(services.dividends.get(stored.id)?.account_id).toBe(main.id);
  });

  it('a change of the broker that leaves the account of another one is rejected, unless the account changes too', () => {
    const { services, xtb, main, trade } = setup();
    const stored = addDividend(services, { account_id: main.id });
    const free = addDividend(services);
    expect(services.dividends.update(stored.id, { broker_id: xtb })).toEqual(ofBroker);
    expect(services.dividends.batchUpdate([stored.id, free.id], { broker_id: xtb })).toEqual(ofBroker);
    expect(services.dividends.get(free.id)?.broker_id).not.toBe(xtb);
    expect(unwrap(services.dividends.update(stored.id, { broker_id: xtb, account_id: trade.id }))).toMatchObject({
      broker_id: xtb,
      account_id: trade.id,
    });
    expect(unwrap(services.dividends.batchUpdate([stored.id, free.id], { broker_id: xtb, account_id: null }))).toEqual({
      updated: 2,
    });
    expect(services.dividends.get(stored.id)).toMatchObject({ broker_id: xtb, account_id: null });
    expect(
      unwrap(services.dividends.batchUpdate([stored.id, free.id], { broker_id: xtb, account_id: trade.id })),
    ).toEqual({ updated: 2 });
  });

  it('an import row with account or account_number gets the account of its broker; a row with the broker alone has none', () => {
    const { services, ibkr, main } = setup();
    const header = ['date', 'broker', 'account', 'account_number', 'stock', 'original_amount', 'original_currency'];
    const result = services.dividends.import([
      header,
      ['2026-03-10', 'IBKR', 'Main', '', 'AAPL', '1', 'USD'],
      ['2026-03-10', 'ibkr', '', '7788', 'AAPL', '2', 'USD'],
      ['2026-03-10', 'IBKR', '', '', 'AAPL', '3', 'USD'],
      ['2026-03-10', 'IBKR', 'Trade', '', 'AAPL', '4', 'USD'],
    ]);
    expect(result).toMatchObject({ imported: 3, failed: 1 });
    expect(result.failedRows[1].slice(-1)[0]).toBe("Couldn't find the account by institution=IBKR, name=Trade");
    expect(
      services.dividends
        .list({ sortBy: 'original_amount', sortOrder: 'asc' })
        .items.map((row) => [row.original_amount, row.account_id, row.broker_id]),
    ).toEqual([
      [1, main.id, ibkr],
      [2, main.id, ibkr],
      [3, null, ibkr],
    ]);
  });
});
