import { describe, it, expect } from 'vitest';
import { newTaxFeeReportServices, unwrap } from './helpers';

const NO_TAXES = { tax: 0, social: 0, medical: 0, military: 0, unknown: 0 };

describe('TaxFeeReportService.history', () => {
  it('the history has one point per year of the range, oldest first, with the taxes by type, the commissions, the hidden fees, and the change of the burden against the year before; a year with nothing is a point of zeros', () => {
    const { reports, tax, commission, transfer, black } = newTaxFeeReportServices();
    tax(100, { date: '2022-03-01', type: 'tax' });
    tax(300, { date: '2023-03-01', type: 'tax' });
    tax(50, { date: '2023-12-31', type: 'social' });
    commission(40, { date: '2023-05-01', type: 'banking', account_id: black.id });
    transfer(90, { sent_date: '2023-12-30', received_date: '2024-01-02' });
    tax(200, { date: '2025-02-01', type: 'medical' });
    tax(999, { date: '2026-01-01' });
    const points = unwrap(reports.history({ currency: 'EUR', from: 2023, to: 2025 }));
    expect(
      points.map(({ year, taxes, by_tax_type, commissions, hidden_fees, burden, yoy_percent }) => ({
        year,
        taxes,
        by_tax_type,
        commissions,
        hidden_fees,
        burden,
        yoy_percent,
      })),
    ).toEqual([
      {
        year: 2023,
        taxes: 350,
        by_tax_type: { ...NO_TAXES, tax: 300, social: 50 },
        commissions: 40,
        hidden_fees: 0,
        burden: 390,
        yoy_percent: null,
      },
      {
        year: 2024,
        taxes: 0,
        by_tax_type: NO_TAXES,
        commissions: 0,
        hidden_fees: 10,
        burden: 10,
        yoy_percent: expect.closeTo(-97.4359, 3) as number,
      },
      {
        year: 2025,
        taxes: 200,
        by_tax_type: { ...NO_TAXES, medical: 200 },
        commissions: 0,
        hidden_fees: 0,
        burden: 200,
        yoy_percent: 1900,
      },
    ]);
    const empty = unwrap(reports.history({ currency: 'EUR', from: 2019, to: 2019 }));
    expect(empty).toEqual([
      {
        year: 2019,
        taxes: 0,
        by_tax_type: NO_TAXES,
        commissions: 0,
        hidden_fees: 0,
        burden: 0,
        gross_income: 0,
        effective_tax_rate: null,
        yoy_percent: null,
        partial: false,
        annualized: null,
      },
    ]);
  });

  it('every year has its gross income and its effective tax rate', () => {
    const { reports, tax, commission, category, income, dividend } = newTaxFeeReportServices();
    const salary = category('Salary');
    const paid = income(salary.id, 1900, { date: '2024-04-01' });
    commission(100, { external: true, income_id: paid.id, date: '2024-04-01' });
    dividend(500, { date: '2025-04-01' });
    tax(300, { date: '2024-05-01' });
    tax(50, { date: '2025-05-01' });
    const points = unwrap(reports.history({ currency: 'EUR', from: 2023, to: 2025 }));
    expect(
      points.map(({ year, gross_income, effective_tax_rate }) => [year, gross_income, effective_tax_rate]),
    ).toEqual([
      [2023, 0, null],
      [2024, 2000, 15],
      [2025, 500, 10],
    ]);
  });

  it('the current year is partial up to the current period and has its run-rate', () => {
    const { reports, tax } = newTaxFeeReportServices();
    tax(100, { date: '2025-01-10' });
    tax(200, { date: '2025-02-10' });
    tax(300, { date: '2025-03-10' });
    const points = unwrap(
      reports.history({
        currency: 'EUR',
        from: 2024,
        to: 2025,
        current_period: { from: '2025-01-01', to: '2025-03-05' },
      }),
    );
    expect(points.map(({ year, burden, partial, annualized }) => ({ year, burden, partial, annualized }))).toEqual([
      { year: 2024, burden: 0, partial: false, annualized: null },
      { year: 2025, burden: 600, partial: true, annualized: 1800 },
    ]);
    const early = unwrap(
      reports.history({
        currency: 'EUR',
        from: 2025,
        to: 2025,
        current_period: { from: '2025-01-01', to: '2025-01-20' },
      }),
    );
    expect(early[0]).toMatchObject({ partial: true, annualized: 1200 });
  });

  it('a current period that starts in the year before has the run-rate of all its whole months', () => {
    const { reports, tax } = newTaxFeeReportServices();
    tax(300, { date: '2024-10-10' });
    tax(100, { date: '2025-01-10' });
    tax(200, { date: '2025-02-10' });
    const current_period = { from: '2024-10-01', to: '2025-03-05' };
    for (const from of [2024, 2025])
      expect(
        unwrap(reports.history({ currency: 'EUR', from, to: 2025, current_period })).find(
          (point) => point.year === 2025,
        ),
      ).toMatchObject({
        year: 2025,
        partial: true,
        annualized: 1440,
      });
  });
});
