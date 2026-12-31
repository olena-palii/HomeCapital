import { describe, it, expect } from 'vitest';
import { investmentSetup, YEAR } from './helpers';

const PERIOD = { ...YEAR, group_by: 'stock' as const };
const PERIOD_METHODS = ['summary', 'holdings', 'monthlyTimeline', 'currencyMix', 'commissions', 'dividends'] as const;
const GROUP_ERROR = 'Invalid group_by: sector. Expected format: asset_class, stock, or broker';

describe('InvestmentReportService options', () => {
  it.each(PERIOD_METHODS)('%s rejects a currency that is not a default one', (method) => {
    const { reports } = investmentSetup();
    expect(reports[method]({ ...PERIOD, currency: 'PLN' })).toEqual({
      ok: false,
      issues: [{ field: 'currency', message: 'Currency PLN is not a default currency' }],
    });
  });

  it.each(PERIOD_METHODS)('%s rejects a date that is not a day', (method) => {
    const { reports } = investmentSetup();
    expect(reports[method]({ ...PERIOD, to: '2025-02-30' })).toEqual({
      ok: false,
      issues: [{ field: 'to', message: 'Invalid date to: 2025-02-30. Expected format: YYYY-MM-DD' }],
    });
  });

  it.each(PERIOD_METHODS)('%s rejects a period out of order', (method) => {
    const { reports } = investmentSetup();
    expect(reports[method]({ ...PERIOD, from: '2025-05-02', to: '2025-05-01' })).toEqual({
      ok: false,
      issues: [{ field: 'from', message: 'Date from cannot be later than date to' }],
    });
  });

  it.each(['history', 'trends'] as const)(
    '%s rejects a currency that is not a default one and a range of years out of order',
    (method) => {
      const { reports } = investmentSetup();
      expect(reports[method]({ currency: 'PLN', from: 2025, to: 2024, selected_year: 2025 })).toEqual({
        ok: false,
        issues: [
          { field: 'currency', message: 'Currency PLN is not a default currency' },
          { field: 'from', message: 'Year from cannot be later than year to' },
        ],
      });
    },
  );

  it('holdings and all time reject a group that is not one of the three', () => {
    const { reports } = investmentSetup();
    const group_by = 'sector' as 'stock';
    expect(reports.holdings({ ...YEAR, group_by })).toEqual({
      ok: false,
      issues: [{ field: 'group_by', message: GROUP_ERROR }],
    });
    expect(reports.allTime({ as_of: '2025-12-31', currency: 'EUR', group_by })).toEqual({
      ok: false,
      issues: [{ field: 'group_by', message: GROUP_ERROR }],
    });
  });

  it('all time rejects a currency that is not a default one and a day that is not a day', () => {
    const { reports } = investmentSetup();
    expect(reports.allTime({ as_of: '2025-02-30', currency: 'PLN', group_by: 'stock' })).toEqual({
      ok: false,
      issues: [
        { field: 'currency', message: 'Currency PLN is not a default currency' },
        { field: 'as_of', message: 'Invalid date as_of: 2025-02-30. Expected format: YYYY-MM-DD' },
      ],
    });
  });
});
