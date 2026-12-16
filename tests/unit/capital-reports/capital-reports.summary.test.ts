import { describe, it, expect } from 'vitest';
import { capitalSetup, unwrap, YEAR } from './helpers';

describe('CapitalReportService.summary', () => {
  it('the capital of a period is of its last day: the investments at their market value, the banks, the cash, and the net worth; crypto is not in it', () => {
    const { reports, black, main, wallet, balance, buy, close, buyCrypto } = capitalSetup();
    buy(10, 100);
    close('VT', '2025-12-30', 120);
    close('VT', '2026-01-05', 999);
    balance(black.id, '2025-12-31', 500);
    balance(black.id, '2026-01-31', 9999);
    balance(main.id, '2025-11-30', 300);
    balance(wallet.id, '2025-10-01', 50);
    buyCrypto(200, 0.01);
    expect(unwrap(reports.summary(YEAR)).end).toEqual({
      as_of: '2025-12-31',
      investments: 1200,
      banks: 800,
      cash: 50,
      liquid_before_taxes: 850,
      taxes_due: 0,
      liquid_cash: 850,
      debts: 0,
      net_worth: 2050,
    });
  });

  it('the taxes due of the tax year of the day are subtracted from the liquid cash and the net worth, which keep their sign when more is due than is held', () => {
    const { reports, black, balance, buy, close, taxRates, income } = capitalSetup();
    taxRates({ 2025: 20 });
    income(10000);
    buy(10, 100);
    close('VT', '2025-12-31', 120);
    balance(black.id, '2025-12-31', 500);
    expect(unwrap(reports.summary(YEAR)).end).toMatchObject({
      investments: 1200,
      liquid_before_taxes: 500,
      taxes_due: 2000,
      liquid_cash: -1500,
      net_worth: -300,
    });
  });

  it('the taxes due of the tax year before count too until May 1, and the years with something due are listed', () => {
    const year2026 = { currency: 'EUR', from: '2026-01-01', to: '2026-03-14' };
    const data = (setup: ReturnType<typeof capitalSetup>) => {
      setup.taxRates({ 2024: 50, 2025: 20, 2026: 10 });
      setup.income(4000, { date: '2024-06-10' });
      setup.income(10000);
      setup.tax(500, { date: '2026-02-01', year: 2025 });
      setup.income(1000, { date: '2026-02-10' });
      setup.balance(setup.black.id, '2026-02-28', 5000);
    };
    const before = capitalSetup();
    data(before);
    const summary = unwrap(before.reports.summary(year2026));
    expect(summary.end).toMatchObject({ taxes_due: 1600, liquid_cash: 3400, net_worth: 3400 });
    expect(summary.taxes_due_by_year).toEqual([
      { tax_year: 2025, due: 1500 },
      { tax_year: 2026, due: 100 },
    ]);
    const after = capitalSetup(() => new Date(2026, 4, 2, 12, 0, 0));
    data(after);
    const settled = unwrap(after.reports.summary({ ...year2026, to: '2026-04-30' }));
    expect(settled.end).toMatchObject({ taxes_due: 100, liquid_cash: 4900 });
    expect(settled.taxes_due_by_year).toEqual([{ tax_year: 2026, due: 100 }]);
  });

  it('the start is the capital of the day before the period, with the change of the net worth, the liquid cash, and the investments in amount and percent', () => {
    const { reports, black, balance, buy, close } = capitalSetup();
    buy(10, 100, { date: '2025-02-10' });
    close('VT', '2025-03-31', 90);
    close('VT', '2025-12-31', 120);
    balance(black.id, '2025-03-31', 1000);
    balance(black.id, '2025-12-31', 1500);
    const summary = unwrap(reports.summary({ ...YEAR, from: '2025-04-01' }));
    expect(summary.period).toEqual({ from: '2025-04-01', to: '2025-12-31' });
    expect(summary.start).toMatchObject({ as_of: '2025-03-31', investments: 900, liquid_cash: 1000, net_worth: 1900 });
    expect(summary.net_worth_change.amount).toBe(800);
    expect(summary.net_worth_change.percent).toBeCloseTo(42.105, 3);
    expect(summary.liquid_cash_change).toEqual({ amount: 500, percent: 50 });
    expect(summary.investments_change.amount).toBe(300);
    expect(summary.investments_change.percent).toBeCloseTo(33.333, 3);
    const fromNothing = unwrap(reports.summary({ ...YEAR, from: '2025-02-01' }));
    expect(fromNothing.start).toMatchObject({ as_of: '2025-01-31', net_worth: 0 });
    expect(fromNothing.net_worth_change).toEqual({ amount: 2700, percent: null });
  });

  it('counts the accounts with a balance and the stocks held, and passes on the warnings of the portfolio and what has no rate', () => {
    const { reports, black, main, wallet, balance, buy, close } = capitalSetup();
    buy(10, 100);
    buy(5, 50, { stock: 'AAA' });
    buy(2, 30, { stock: 'BND', original_currency: 'GBP' });
    close('VT', '2025-12-31', 120);
    balance(black.id, '2025-12-31', 500);
    balance(black.id, '2025-12-31', 30, { original_currency: 'PLN' });
    balance(main.id, '2025-12-31', 300);
    balance(wallet.id, '2024-12-31', 50);
    const summary = unwrap(reports.summary(YEAR));
    expect(summary).toMatchObject({ accounts: 3, stocks: 3 });
    expect(summary.missing_prices.map((missing) => missing.ticker)).toEqual(['AAA', 'BND']);
    expect(summary.oversold).toEqual([]);
    expect(summary.unconverted).toEqual({ count: 2, currencies: ['GBP', 'PLN'] });
  });
});
