import { describe, it, expect } from 'vitest';
import { capitalSetup, unwrap, YEAR } from './helpers';

describe('CapitalReportService reasons', () => {
  it('accounts of equal amounts keep the order of AccountBalanceService: by institution, then account', () => {
    const { services, reports, bank, black, main, wallet, euro, balance } = capitalSetup();
    const amber = unwrap(services.accounts.create({ institution_id: bank.id, name: 'Amber' }));
    for (const account of [black, main, wallet, euro, amber]) balance(account.id, '2025-12-31', 100);
    const { rows } = unwrap(reports.accounts(YEAR));
    expect(rows.map((row) => [row.institution, row.account])).toEqual([
      ['Binance', 'Euro'],
      ['Cash', 'Wallet'],
      ['Interactive Brokers', 'Main'],
      ['Monobank', 'Amber'],
      ['Monobank', 'Black'],
    ]);
  });
});
