import { describe, it, expect } from 'vitest';
import { newTaxFeeReportServices, unwrap, YEAR } from './helpers';

describe('TaxFeeReportService.summary, taxes', () => {
  it('the summary of a period has its taxes by type with total and count, and the total of the taxes', () => {
    const { reports, tax } = newTaxFeeReportServices();
    tax(100, { type: 'tax' });
    tax(50, { type: 'tax', date: '2025-02-01' });
    tax(30, { type: 'social' });
    const summary = unwrap(reports.summary(YEAR));
    expect(summary.taxes).toBe(180);
    expect(summary.taxes_by_type.map(({ type, total, count }) => ({ type, total, count }))).toEqual([
      { type: 'tax', total: 150, count: 2 },
      { type: 'social', total: 30, count: 1 },
    ]);
  });

  it('taxes count by their date, not by their tax year; a tax outside the period is not counted', () => {
    const { reports, tax } = newTaxFeeReportServices();
    tax(100, { date: '2025-03-10', year: 2024 });
    tax(40, { date: '2026-02-10', year: 2025 });
    tax(20, { date: '2024-12-31' });
    tax(10, { date: '2025-12-31' });
    expect(unwrap(reports.summary(YEAR)).taxes).toBe(110);
  });

  it('a tax with withheld set and an External tax are withheld, every other tax is direct, per type and in total, with the percent of the withheld of the taxes', () => {
    const { reports, tax, black } = newTaxFeeReportServices();
    tax(100, { type: 'tax', withheld: true, account_id: black.id });
    tax(50, { type: 'tax', external: true });
    tax(150, { type: 'tax', account_id: black.id });
    tax(100, { type: 'social' });
    const summary = unwrap(reports.summary(YEAR));
    expect(summary).toMatchObject({ taxes: 400, direct_taxes: 250, withheld_taxes: 150, withheld_percent: 37.5 });
    expect(summary.taxes_by_type.map(({ type, direct, withheld }) => ({ type, direct, withheld }))).toEqual([
      { type: 'tax', direct: 150, withheld: 150 },
      { type: 'social', direct: 100, withheld: 0 },
    ]);
  });

  it('a return lowers its type, and a type not above zero takes no share', () => {
    const { reports, tax } = newTaxFeeReportServices();
    const paid = tax(350, { type: 'tax' });
    tax(-50, { type: 'tax', refund_of_id: paid.id, date: '2025-07-01' });
    tax(100, { type: 'social' });
    tax(-20, { type: 'medical' });
    const summary = unwrap(reports.summary(YEAR));
    expect(summary.taxes).toBe(380);
    expect(summary.taxes_by_type.map(({ type, total, total_percent }) => ({ type, total, total_percent }))).toEqual([
      { type: 'tax', total: 300, total_percent: 75 },
      { type: 'social', total: 100, total_percent: 25 },
      { type: 'medical', total: -20, total_percent: null },
    ]);
  });

  it('a type lists its countries, largest first, the taxes without a country as one of them; types come largest first, then by name, and a type with nothing is left out', () => {
    const { reports, tax } = newTaxFeeReportServices();
    tax(100, { type: 'tax', country: 'UA' });
    tax(30, { type: 'tax', country: 'UA', withheld: true });
    tax(200, { type: 'tax', country: 'US' });
    tax(60, { type: 'tax' });
    tax(60, { type: 'medical', country: 'PL' });
    tax(60, { type: 'social' });
    tax(40, { type: 'military', original_currency: 'PLN' });
    const rows = unwrap(reports.summary(YEAR)).taxes_by_type;
    expect(rows.map(({ type, countries }) => ({ type, countries }))).toEqual([
      {
        type: 'tax',
        countries: [
          { country: 'US', amount: 200, percent: (200 / 390) * 100 },
          { country: 'UA', amount: 130, percent: (130 / 390) * 100 },
          { country: null, amount: 60, percent: (60 / 390) * 100 },
        ],
      },
      { type: 'medical', countries: [{ country: 'PL', amount: 60, percent: 100 }] },
      { type: 'social', countries: [{ country: null, amount: 60, percent: 100 }] },
    ]);
  });
});
