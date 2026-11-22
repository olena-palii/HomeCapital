import { describe, it, expect } from 'vitest';
import { addBalance, addRate, newBalanceServices } from './helpers';
import type { BalanceServices } from './helpers';

/** The design's example: Bank A 2023-05 1,000, Bank A 2024-03 1,200, Bank B 2023-11 500. */
function example(services: BalanceServices) {
  addBalance(services, { name: 'Bank A', date: '2023-05-10', original_amount: 1000 });
  addBalance(services, { name: 'Bank A', date: '2024-03-10', original_amount: 1200 });
  addBalance(services, { name: 'Bank B', date: '2023-11-10', original_amount: 500 });
}

const year = (y: number) => ({ date_from: `${y}-01-01`, date_to: `${y}-12-31` });

describe('BalanceService.list summary', () => {
  it('of a year adds the latest balance of every name up to December 31, from that year or before', () => {
    const services = newBalanceServices();
    example(services);
    expect(services.balances.list({ currency: 'EUR', ...year(2024) }).summary).toEqual({
      totalAmount: 1700,
      currency: 'EUR',
      unconverted: 0,
      count: 2,
    });
    expect(services.balances.list({ currency: 'EUR', ...year(2023) }).summary?.totalAmount).toBe(1500);
  });

  it('of All adds the latest balance of every name', () => {
    const services = newBalanceServices();
    example(services);
    addBalance(services, { name: 'Bank B', date: '2026-01-10', original_amount: 300 });
    expect(services.balances.list({ currency: 'EUR' }).summary).toMatchObject({ totalAmount: 1500, count: 2 });
  });

  it('of a month adds the latest balances up to its last day', () => {
    const services = newBalanceServices();
    example(services);
    const march = services.balances.list({ currency: 'EUR', date_from: '2024-03-01', date_to: '2024-03-31' });
    const february = services.balances.list({ currency: 'EUR', date_from: '2024-02-01', date_to: '2024-02-29' });
    expect(march.summary?.totalAmount).toBe(1700);
    expect(february.summary?.totalAmount).toBe(1500);
  });

  it('groups names ignoring case and surrounding spaces', () => {
    const services = newBalanceServices();
    addBalance(services, { name: 'Bank A', date: '2026-03-01', original_amount: 100 });
    addBalance(services, { name: ' bank a ', date: '2026-03-05', original_amount: 200 });
    expect(services.balances.list({ currency: 'EUR' }).summary).toMatchObject({ totalAmount: 200, count: 1 });
  });

  it('of two balances of a name on the same date counts the one added last', () => {
    const services = newBalanceServices();
    addBalance(services, { original_amount: 200 });
    addBalance(services, { original_amount: 100 });
    expect(services.balances.list({ currency: 'EUR' }).summary).toMatchObject({ totalAmount: 100, count: 1 });
  });

  it('counts a latest balance without a rate as unconverted, adds 0 for it, and counts names', () => {
    const services = newBalanceServices();
    addBalance(services, { name: 'Bank A', original_amount: 100 });
    addBalance(services, { name: 'Bank B', date: '2026-03-01', original_amount: 50 });
    addBalance(services, { name: 'Bank B', original_amount: 70, original_currency: 'CZK' }); // no rate
    expect(services.balances.list({ currency: 'EUR' }).summary).toEqual({
      totalAmount: 100,
      currency: 'EUR',
      unconverted: 1,
      count: 2,
    });
  });

  it('follows the Names, Cash, and Original Currency filters and the search', () => {
    const services = newBalanceServices();
    addRate(services, '2026-03-10', 'USD', 'EUR', 0.5);
    addBalance(services, { name: 'Bank A', original_amount: 1, cash: true, description: 'Main' });
    addBalance(services, { name: 'Bank B', original_amount: 2, cash: true, description: 'Main' });
    addBalance(services, { name: 'Wallet', original_amount: 4, description: 'Main' });
    addBalance(services, {
      name: 'Safe',
      original_amount: 8,
      cash: true,
      original_currency: 'USD',
      description: 'Main',
    });
    addBalance(services, { name: 'Box', original_amount: 16, cash: true, description: 'Spare' });
    const filtered = (filter: Record<string, unknown>) =>
      services.balances.list({ currency: 'EUR', ...filter }).summary?.totalAmount;
    expect(filtered({ name: ['Bank A', 'Wallet'] })).toBe(5);
    expect(filtered({ cash: 'no' })).toBe(4);
    expect(filtered({ original_currency: ['USD'] })).toBe(4);
    expect(filtered({ search: 'main' })).toBe(11);
  });
});
