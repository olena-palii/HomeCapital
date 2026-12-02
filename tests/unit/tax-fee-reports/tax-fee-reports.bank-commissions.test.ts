import { describe, it, expect } from 'vitest';
import { newTaxFeeReportServices, unwrap, YEAR } from './helpers';

describe('TaxFeeReportService.bankCommissions', () => {
  it('the bank commissions have per institution the commissions of the types banking and atm, the hidden fees, and their count, largest total first; a broker or unknown commission is not in them', () => {
    const { services, reports, commission, transfer, bank, black, brokerAccount } = newTaxFeeReportServices();
    const other = unwrap(services.institutions.create({ name: 'Alpha Bank', kind: 'bank' }));
    const alpha = unwrap(services.accounts.create({ institution_id: other.id, name: 'Card' }));
    commission(5, { type: 'banking', account_id: black.id });
    commission(3, { type: 'atm', account_id: black.id });
    commission(20, { type: 'atm', account_id: alpha.id });
    commission(4, { type: 'banking', external: true });
    commission(50, { type: 'broker', account_id: brokerAccount.id });
    commission(60, { type: 'unknown' });
    transfer(96);
    const report = unwrap(reports.bankCommissions(YEAR));
    expect(report.rows).toEqual([
      {
        institution_id: other.id,
        institution: 'Alpha Bank',
        external: false,
        commissions: 20,
        hidden_fees: 0,
        total: 20,
        count: 1,
      },
      {
        institution_id: bank.id,
        institution: 'Monobank',
        external: false,
        commissions: 8,
        hidden_fees: 4,
        total: 12,
        count: 3,
      },
      {
        institution_id: null,
        institution: 'External',
        external: true,
        commissions: 4,
        hidden_fees: 0,
        total: 4,
        count: 1,
      },
    ]);
  });

  it('a banking commission with the investment flag counts, and the totals name the number of transfers with a hidden fee', () => {
    const { reports, commission, transfer, black } = newTaxFeeReportServices();
    commission(6, { type: 'banking', account_id: black.id, investment: true });
    transfer(97);
    transfer(99, { received_date: '2025-08-01' });
    transfer(100);
    expect(unwrap(reports.bankCommissions(YEAR))).toMatchObject({
      commissions: 6,
      hidden_fees: 4,
      total: 10,
      hidden_fee_transfers: 2,
    });
  });

  it('a hidden fee without a rate is not counted among the transfers with a hidden fee', () => {
    const { reports, transfer } = newTaxFeeReportServices();
    transfer(95, { sent_currency: 'USD', received_currency: 'USD' });
    expect(unwrap(reports.bankCommissions(YEAR))).toMatchObject({ rows: [], hidden_fees: 0, hidden_fee_transfers: 0 });
  });
});
