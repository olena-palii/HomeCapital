import { describe, it, expect } from 'vitest';
import { newTaxFeeReportServices, unwrap, YEAR } from './helpers';

describe('TaxFeeReportService top lists', () => {
  it('the top taxes are the largest of the period, then the latest, then by id, 5 by default, each with its type, country, and whether it was withheld; a return is not in them', () => {
    const { reports, tax, rate } = newTaxFeeReportServices();
    rate('2025-04-01', 'USD', 'EUR', 0.5);
    const big = tax(500, { date: '2025-02-01', type: 'social', country: 'UA', description: 'Q1' });
    const early = tax(100, { date: '2025-03-01' });
    const late = tax(100, { date: '2025-05-01', withheld: true });
    const sameDay = tax(100, { date: '2025-05-01', external: true });
    const dollars = tax(400, { date: '2025-04-01', original_currency: 'USD' });
    tax(50, { date: '2025-06-01' });
    tax(-600, { date: '2025-07-01', refund_of_id: big.id });
    tax(900, { date: '2024-12-31' });
    const top = unwrap(reports.topTaxes(YEAR));
    expect(top.map((row) => row.id)).toEqual([big.id, dollars.id, sameDay.id, late.id, early.id]);
    expect(top[0]).toEqual({
      id: big.id,
      date: '2025-02-01',
      description: 'Q1',
      original_amount: 500,
      original_currency: 'EUR',
      amount: 500,
      type: 'social',
      country: 'UA',
      withheld: false,
    });
    expect(top[1]).toMatchObject({ original_amount: 400, original_currency: 'USD', amount: 200 });
    expect(top.slice(2, 4).map((row) => row.withheld)).toEqual([true, true]);
    expect(unwrap(reports.topTaxes({ ...YEAR, limit: 1 })).map((row) => row.id)).toEqual([big.id]);
  });

  it('the top commissions are the largest explicit commissions with their type and institution; a refund and a hidden fee are not in them', () => {
    const { reports, commission, transfer, bank, black, brokerAccount, broker } = newTaxFeeReportServices();
    const fee = commission(30, { type: 'broker', account_id: brokerAccount.id, description: 'Trade' });
    commission(-40, { type: 'broker', account_id: brokerAccount.id, refund_of_id: fee.id, date: '2025-07-01' });
    const atm = commission(10, { type: 'atm', account_id: black.id });
    const outside = commission(20, { type: 'banking', external: true });
    transfer(50);
    const top = unwrap(reports.topCommissions(YEAR));
    expect(top).toEqual([
      {
        id: fee.id,
        date: '2025-06-10',
        description: 'Trade',
        original_amount: 30,
        original_currency: 'EUR',
        amount: 30,
        type: 'broker',
        institution_id: broker.id,
        institution: 'Interactive Brokers',
        external: false,
      },
      expect.objectContaining({
        id: outside.id,
        type: 'banking',
        institution_id: null,
        institution: 'External',
        external: true,
      }),
      expect.objectContaining({ id: atm.id, type: 'atm', institution_id: bank.id, institution: 'Monobank' }),
    ]);
  });

  it('the top hidden fees are the transfers with the largest hidden fee, each with its received date, account, institution, and amount in the received currency', () => {
    const { reports, transfer, rate, bank, white, brokerAccount, broker } = newTaxFeeReportServices();
    rate('2025-06-10', 'EUR', 'USD', 1.2);
    const small = transfer(98);
    const dollars = transfer(100, { received_currency: 'USD', received_date: '2025-06-12' });
    const late = transfer(98, { received_date: '2025-08-01', to_account_id: brokerAccount.id });
    const big = transfer(90);
    transfer(100);
    const top = unwrap(reports.topHiddenFees(YEAR));
    expect(top.map((row) => row.transfer_id)).toEqual([dollars.id, big.id, late.id, small.id]);
    expect(top[0]).toEqual({
      transfer_id: dollars.id,
      date: '2025-06-12',
      account_id: white.id,
      institution_id: bank.id,
      institution: 'Monobank',
      external: false,
      original_amount: 20,
      original_currency: 'USD',
      amount: expect.closeTo(20 / 1.2, 6) as number,
    });
    expect(top[2]).toMatchObject({ institution_id: broker.id, institution: 'Interactive Brokers' });
  });
});
