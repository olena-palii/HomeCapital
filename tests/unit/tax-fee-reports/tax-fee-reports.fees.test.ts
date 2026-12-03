import { describe, it, expect } from 'vitest';
import { newTaxFeeReportServices, unwrap, YEAR } from './helpers';

describe('TaxFeeReportService.summary, fees', () => {
  it('the fees by type have a row per type of the commissions of the period, External or on an account, refunds with their sign, whatever the investment flag', () => {
    const { reports, commission, black, brokerAccount } = newTaxFeeReportServices();
    commission(10, { type: 'banking', account_id: black.id });
    commission(5, { type: 'banking', external: true });
    commission(2, { type: 'banking', account_id: black.id, investment: true });
    const paid = commission(20, { type: 'broker', account_id: brokerAccount.id, investment: true });
    commission(-4, { type: 'broker', account_id: brokerAccount.id, refund_of_id: paid.id, date: '2025-07-01' });
    commission(3, { type: 'atm', account_id: black.id });
    commission(1, { date: '2024-12-31', type: 'atm', account_id: black.id });
    const summary = unwrap(reports.summary(YEAR));
    expect(summary.commissions).toBe(36);
    expect(summary.fees_by_type.map(({ type, total, count }) => ({ type, total, count }))).toEqual([
      { type: 'banking', total: 17, count: 3 },
      { type: 'broker', total: 16, count: 2 },
      { type: 'atm', total: 3, count: 1 },
    ]);
  });

  it('the hidden fees of the transfers received in the period are the row hidden_fee, counted by transfers', () => {
    const { reports, transfer, commission, black } = newTaxFeeReportServices();
    transfer(98);
    transfer(99, { received_date: '2025-09-01' });
    transfer(100);
    transfer(90, { sent_date: '2025-12-30', received_date: '2026-01-02' });
    transfer(95, { sent_date: '2024-12-30', received_date: '2025-01-02' });
    commission(1, { type: 'banking', account_id: black.id });
    const summary = unwrap(reports.summary(YEAR));
    expect(summary.hidden_fees).toBe(8);
    expect(summary.fees_by_type.map(({ type, total, count }) => ({ type, total, count }))).toEqual([
      { type: 'hidden_fee', total: 8, count: 3 },
      { type: 'banking', total: 1, count: 1 },
    ]);
  });

  it('an External commission linked to a transfer is in the row of its type and lowers the hidden fee of the transfer, so the fees stay the same', () => {
    const { reports, transfer, commission } = newTaxFeeReportServices();
    const moved = transfer(90);
    commission(4, { type: 'banking', external: true, transfer_id: moved.id });
    const summary = unwrap(reports.summary(YEAR));
    expect(summary.fees_by_type.map(({ type, total }) => ({ type, total }))).toEqual([
      { type: 'hidden_fee', total: 6 },
      { type: 'banking', total: 4 },
    ]);
    expect(summary.commissions + summary.hidden_fees).toBe(10);
  });

  it('the institution of a commission is its own, then that of its account, then External for an External one, then Unknown; the institution of a hidden fee is that of the account that received', () => {
    const { reports, transfer, commission, bank, broker, black, brokerAccount } = newTaxFeeReportServices();
    commission(8, { type: 'broker', account_id: brokerAccount.id });
    commission(7, { type: 'broker', external: true, institution_id: broker.id });
    commission(6, { type: 'broker', external: true });
    commission(5, { type: 'unknown' });
    commission(4, { type: 'banking', account_id: black.id });
    transfer(97);
    const rows = unwrap(reports.summary(YEAR)).fees_by_type;
    const institutionsOf = (type: string) =>
      rows
        .find((row) => row.type === type)
        ?.institutions.map(({ institution_id, institution, external }) => ({ institution_id, institution, external }));
    expect(institutionsOf('broker')).toEqual([
      { institution_id: broker.id, institution: 'Interactive Brokers', external: false },
      { institution_id: null, institution: 'External', external: true },
    ]);
    expect(institutionsOf('unknown')).toEqual([{ institution_id: null, institution: 'Unknown', external: false }]);
    expect(institutionsOf('banking')).toEqual([{ institution_id: bank.id, institution: 'Monobank', external: false }]);
    expect(institutionsOf('hidden_fee')).toEqual([
      { institution_id: bank.id, institution: 'Monobank', external: false },
    ]);
  });

  it('a type lists its institutions with amount and count, largest first', () => {
    const { services, reports, commission, bank, black } = newTaxFeeReportServices();
    const other = unwrap(services.institutions.create({ name: 'Alpha Bank', kind: 'bank' }));
    const alpha = unwrap(services.accounts.create({ institution_id: other.id, name: 'Card' }));
    commission(3, { type: 'banking', account_id: black.id });
    commission(4, { type: 'banking', account_id: black.id, date: '2025-02-10' });
    commission(10, { type: 'banking', account_id: alpha.id });
    commission(7, { type: 'banking', external: true });
    const row = unwrap(reports.summary(YEAR)).fees_by_type[0];
    expect(row.institutions).toEqual([
      {
        institution_id: other.id,
        institution: 'Alpha Bank',
        external: false,
        amount: 10,
        percent: (10 / 24) * 100,
        count: 1,
      },
      { institution_id: null, institution: 'External', external: true, amount: 7, percent: (7 / 24) * 100, count: 1 },
      {
        institution_id: bank.id,
        institution: 'Monobank',
        external: false,
        amount: 7,
        percent: (7 / 24) * 100,
        count: 2,
      },
    ]);
  });
});
