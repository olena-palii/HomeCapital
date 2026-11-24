import { describe, it, expect } from 'vitest';
import { addAccount, addBalance, addBank, addRate, newBalanceServices } from './helpers';
import type { BalanceServices } from './helpers';

const year = (y: number) => ({ date_from: `${y}-01-01`, date_to: `${y}-12-31` });

/** The summary of the balances in EUR, of these list filters. */
const summary = (services: BalanceServices, filter: Record<string, unknown> = {}) =>
  services.balances.list({ currency: 'EUR', ...filter }).summary;

describe('BalanceService.list summary', () => {
  it('sums two balances of Monobank UAH on 2025-12-31', () => {
    const services = newBalanceServices();
    addRate(services, '2025-12-31', 'UAH', 'EUR', 0.02);
    const mono = addBank(services, 'Monobank');
    for (const amount of [30000, 47000])
      addBalance(services, {
        institution_id: mono.id,
        date: '2025-12-31',
        original_amount: amount,
        original_currency: 'UAH',
      });
    expect(summary(services, year(2025))).toEqual({ totalAmount: 1540, currency: 'EUR', unconverted: 0, count: 1 });
  });

  it('counts Ukrsibbank UAH, USD, and EUR on one date as three accounts', () => {
    const services = newBalanceServices();
    const ukrsib = addBank(services, 'Ukrsibbank');
    for (const currency of ['UAH', 'USD', 'EUR'])
      addBalance(services, { institution_id: ukrsib.id, original_currency: currency });
    expect(summary(services, year(2026))).toEqual({ totalAmount: 10, currency: 'EUR', unconverted: 2, count: 3 });
  });

  it('counts two accounts of one institution in one currency as two, and a multi-currency account once per currency', () => {
    const services = newBalanceServices();
    const mono = addBank(services, 'Monobank');
    const black = addAccount(services, { institution_id: mono.id, name: 'Black', currency: 'EUR' });
    const white = addAccount(services, { institution_id: mono.id, name: 'White' });
    addBalance(services, { account_id: black.id, original_amount: 100 });
    addBalance(services, { account_id: white.id, original_amount: 20, date: '2026-02-01' });
    addBalance(services, { account_id: white.id, original_amount: 30 });
    expect(summary(services, year(2026))).toEqual({ totalAmount: 130, currency: 'EUR', unconverted: 0, count: 2 });
    addBalance(services, { account_id: white.id, original_currency: 'USD' });
    expect(summary(services, year(2026))).toMatchObject({ totalAmount: 130, unconverted: 1, count: 3 });
  });

  it('counts an account with a balance in 2022 and none in 2023 in 2022 and not in 2023', () => {
    const services = newBalanceServices();
    addBalance(services, { date: '2022-12-31', original_amount: 4000 });
    addBalance(services, { date: '2023-06-30', original_amount: 100, original_currency: 'USD' });
    expect(summary(services, year(2022))).toMatchObject({ totalAmount: 4000, count: 1 });
    expect(summary(services, year(2023))).toMatchObject({ totalAmount: 0, count: 1, unconverted: 1 });
  });

  it('of two dates of one account in a year counts only the later date', () => {
    const services = newBalanceServices();
    addBalance(services, { date: '2026-01-10', original_amount: 100 });
    addBalance(services, { date: '2026-01-10', original_amount: 50 });
    addBalance(services, { date: '2026-02-10', original_amount: 70 });
    expect(summary(services, year(2026))).toMatchObject({ totalAmount: 70, count: 1 });
  });

  it('of a month counts the latest date of each account in its year up to the month end', () => {
    const services = newBalanceServices();
    const mono = addBank(services, 'Monobank');
    addBalance(services, { date: '2025-12-31', original_amount: 1000, institution_id: mono.id });
    addBalance(services, { date: '2026-01-15', original_amount: 100 });
    addBalance(services, { date: '2026-03-05', original_amount: 300 });
    const month = (from: string, to: string) => summary(services, { date_from: from, date_to: to });
    expect(month('2026-02-01', '2026-02-28')).toMatchObject({ totalAmount: 100, count: 1 });
    expect(month('2026-03-01', '2026-03-31')).toMatchObject({ totalAmount: 300, count: 1 });
  });

  it('with no date range is the total of the latest year with balances', () => {
    const services = newBalanceServices();
    const mono = addBank(services, 'Monobank');
    addBalance(services, { date: '2024-12-31', original_amount: 500, institution_id: mono.id });
    addBalance(services, { date: '2025-06-30', original_amount: 200 });
    addBalance(services, { date: '2025-12-31', original_amount: 300 });
    expect(summary(services)).toMatchObject({ totalAmount: 300, count: 1 });
  });

  it('search by an institution name counts the found accounts only', () => {
    const services = newBalanceServices();
    const mono = addBank(services, 'Monobank');
    addBalance(services, { institution_id: mono.id, original_amount: 70 });
    addBalance(services, { original_amount: 500 });
    expect(summary(services, { ...year(2026), search: 'mono' })).toMatchObject({ totalAmount: 70, count: 1 });
  });
});
