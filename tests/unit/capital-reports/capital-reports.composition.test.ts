import { describe, it, expect } from 'vitest';
import { CASH_INSTITUTION_ID } from '@services';
import { capitalSetup, unwrap, YEAR } from './helpers';
import { importOperations } from '../account-balances/statements';

/**
 * At the end of 2025: VT at IBKR worth 1,200 EUR and AAA at IBKR worth 225 EUR (250 USD); Black holds 500 EUR and
 * 100 USD (90 EUR), the IBKR account Main 300 EUR, the Wallet of Cash 50 EUR; 2,000 EUR of taxes are due.
 */
function compositionData() {
  const setup = capitalSetup();
  const { black, main, wallet, balance, buy, close, stock, rate, taxRates, income } = setup;
  rate('2025-12-31', 'USD', 'EUR', 0.9);
  buy(10, 100);
  buy(5, 40, { stock: 'AAA' });
  stock('AAA', { currency: 'USD' });
  close('VT', '2025-12-31', 120);
  close('AAA', '2025-12-31', 50);
  balance(black.id, '2025-12-31', 500);
  balance(black.id, '2025-12-31', 100, { original_currency: 'USD' });
  balance(main.id, '2025-12-31', 300);
  balance(wallet.id, '2025-12-31', 50);
  taxRates({ 2025: 20 });
  income(10000);
  return setup;
}

describe('CapitalReportService.summary composition', () => {
  it('by type has the investments, the banks, and the cash before taxes, with their shares', () => {
    const { reports } = compositionData();
    const { by_type } = unwrap(reports.summary(YEAR)).composition;
    expect(by_type.map(({ key, name, amount }) => [key, name, amount])).toEqual([
      ['investments', 'Investments', 1425],
      ['banks', 'Banks', 890],
      ['cash', 'Cash', 50],
    ]);
    expect(by_type[0].percent).toBeCloseTo((1425 / 2365) * 100, 6);
    expect(by_type[2].percent).toBeCloseTo((50 / 2365) * 100, 6);
  });

  it('by institution adds the portfolio of a broker to its money, with Cash as one, largest first', () => {
    const { reports, ibkr, bank } = compositionData();
    const { by_institution } = unwrap(reports.summary(YEAR)).composition;
    expect(by_institution.map(({ key, name, amount }) => [key, name, amount])).toEqual([
      [String(ibkr.id), 'Interactive Brokers', 1725],
      [String(bank.id), 'Monobank', 590],
      [String(CASH_INSTITUTION_ID), 'Cash', 50],
    ]);
    expect(by_institution[1].percent).toBeCloseTo((590 / 2365) * 100, 6);
  });

  it('by currency adds the stocks by their trading currency to the balances by their original currency', () => {
    const { reports } = compositionData();
    const { by_currency } = unwrap(reports.summary(YEAR)).composition;
    expect(by_currency.map(({ key, name, amount }) => [key, name, amount])).toEqual([
      ['EUR', 'EUR', 2050],
      ['USD', 'USD', 315],
    ]);
    expect(by_currency[1].percent).toBeCloseTo((315 / 2365) * 100, 6);
  });

  it('by type takes off the rest of the Borrowed debts open on the day as Debts, and nothing of closed or Lent ones', () => {
    const setup = compositionData();
    const { services, reports, bank, rate } = setup;
    const credit = unwrap(services.accounts.create({ institution_id: bank.id, name: 'Credit' }));
    importOperations(services, credit.id, [
      { date: '2025-03-01', amount: 300, values: { bank_description: 'Loan' } },
      { date: '2025-10-01', amount: -100 },
      { date: '2026-01-05', amount: -200 },
    ]);
    const [loan, first, later] = services.transactions
      .list({ size: 100, sortBy: 'date', sortOrder: 'asc' })
      .items.filter((row) => row.account_id === credit.id)
      .map((row) => row.id);
    const opened = unwrap(services.transactionLinks.create(loan, 'debt_records', { kind: 'opening' }));
    const debt = services.debts.list().items.find((row) => row.opening_transaction_id === loan);
    void opened;
    const repay = (id: number) =>
      unwrap(services.transactionLinks.create(id, 'debt_records', { kind: 'repayment', debt_id: debt?.id }));
    repay(first);
    repay(later);
    const byHand = (input: Record<string, unknown>) =>
      unwrap(services.debts.create({ direction: 'borrowed', currency: 'EUR', start: '2025-01-01', ...input }));
    byHand({ name: 'Bank', amount: 1000 });
    byHand({ name: 'Dollars', amount: 100, currency: 'USD', start: '2025-06-01' });
    byHand({ name: 'Next year', amount: 700, start: '2026-01-01' });
    byHand({ name: 'Anna', amount: 400, direction: 'lent' });
    const closed = byHand({ name: 'Closed', amount: 50 });
    unwrap(services.debts.close(closed.id));
    rate('2025-12-31', 'USD', 'EUR', 0.9);

    const summary = unwrap(reports.summary(YEAR));
    expect(summary.composition.by_type.map(({ key, name, amount }) => [key, name, amount])).toEqual([
      ['investments', 'Investments', 1425],
      ['banks', 'Banks', 1090],
      ['cash', 'Cash', 50],
      ['debts', 'Debts', -1290],
    ]);
    expect(summary.end).toMatchObject({ debts: 1290, net_worth: 1425 + 1090 + 50 - 2000 - 1290 });
    expect(reports.on('2026-03-15', 'EUR').totals.debts).toBe(1000 + 700 + 90);
  });
});
