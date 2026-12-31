import { describe, expect, it } from 'vitest';
import {
  historyLabels,
  monthBars,
  periodBarOf,
  recordsNote,
  trendItems,
} from '../../../../src/pages/reports/report-helpers';

describe('trendItems', () => {
  const meta = {
    taxes: { name: 'Taxes', color: '#dc2626', favorable: 'down' as const },
    savings: { name: 'Net Savings', color: '#16a34a' },
  };

  const rows = [
    {
      key: 'taxes' as const,
      growth_percent: 50,
      points: [
        { year: 2023, amount: 0, partial: false },
        { year: 2024, amount: 100, partial: false },
        { year: 2025, amount: 150, partial: false },
        { year: 2026, amount: 40, partial: true },
      ],
    },
  ];
  const endpointsOf = (selectedYear: number) => trendItems(rows, (key) => meta[key], selectedYear)[0];

  it('trend items are labeled with the selected year and the year before, and take their name, color, and direction from the meta', () => {
    expect(endpointsOf(2025)).toMatchObject({
      key: 'taxes',
      name: 'Taxes',
      color: '#dc2626',
      favorable: 'down',
      growthPercent: 50,
      firstYear: 2024,
      firstAmount: 100,
      latestYear: 2025,
      latestAmount: 150,
    });
    expect(endpointsOf(2025).points).toHaveLength(4);
    expect(endpointsOf(2026), 'the year in progress').toMatchObject({
      firstYear: 2025,
      firstAmount: 150,
      latestYear: 2026,
      latestAmount: 40,
    });
  });

  it('without a year before, the labels are the first year above 0 and the selected year', () => {
    expect(endpointsOf(2023)).toMatchObject({ firstYear: 2024, firstAmount: 100, latestYear: 2023, latestAmount: 0 });
  });

  it('a row without points is labeled with the selected year', () => {
    const [item] = trendItems(
      [{ key: 'savings' as const, growth_percent: null, points: [] }],
      (key) => meta[key],
      2026,
    );
    expect(item).toMatchObject({ firstYear: 2026, firstAmount: 0, latestYear: 2026, latestAmount: 0 });
  });
});

describe('historyLabels', () => {
  it('a partial year is labeled with its estimate, a whole year with its change, colored by the favorable direction', () => {
    expect(historyLabels({ partial: true, annualized: 147700, yoy_percent: 12 }, '€', 'down')).toEqual({
      topLabel: 'Est. 147.7k €',
      topLabelTone: 'muted',
      projectedTotal: 147700,
      tooltipRows: [
        { label: 'Projected full year', value: '147,700.00 €' },
        { label: 'Change vs previous', value: '+12.0%' },
      ],
    });
    expect(historyLabels({ partial: false, annualized: null, yoy_percent: 12 }, '€', 'down')).toEqual({
      topLabel: '+12.0%',
      topLabelTone: 'danger',
      projectedTotal: null,
      tooltipRows: [{ label: 'Change vs previous', value: '+12.0%' }],
    });
    expect(historyLabels({ partial: false, annualized: null, yoy_percent: 12 }, '€', 'up').topLabelTone).toBe(
      'success',
    );
    expect(historyLabels({ partial: false, annualized: null, yoy_percent: -5 }, '€', 'down').topLabelTone).toBe(
      'success',
    );
    expect(historyLabels({ partial: false, annualized: null, yoy_percent: -5 }, '€', 'up').topLabelTone).toBe('danger');
    expect(historyLabels({ partial: false, annualized: null, yoy_percent: 0 }, '€', 'up').topLabelTone).toBe('muted');
  });

  it('a year without an estimate and without a year before has no label', () => {
    expect(historyLabels({ partial: true, annualized: null, yoy_percent: null }, '€', 'up')).toEqual({
      projectedTotal: null,
      tooltipRows: [],
    });
  });
});

describe('periodBarOf', () => {
  const summary = {
    period: { from: '2025-03-01', to: '2025-11-22' },
    whole_months: { from: '2025-03-01', to: '2025-10-31', months: 8 },
    unconverted: { count: 0, currencies: [] as string[] },
  };

  it('gives the period and the months of the averages, and no warning when every record has a rate', () => {
    expect(periodBarOf(summary)).toEqual({
      period: '2025-03-01 – 2025-11-22',
      monthlyNote: 'Mar–Oct · 8 whole months',
      unconverted: undefined,
      note: undefined,
      extra: undefined,
    });
  });

  it('names the records left out for lack of a rate, with what the page adds to the bar', () => {
    const onOpenCurrencies = () => {};
    const bar = periodBarOf(
      { ...summary, unconverted: { count: 2, currencies: ['PLN', 'UAH'] } },
      { noun: 'record', onOpenCurrencies, note: { label: 'Tax Year', value: '2025' } },
    );
    expect(bar?.unconverted).toEqual({ count: 2, currencies: ['PLN', 'UAH'], noun: 'record', onOpenCurrencies });
    expect(bar?.note).toEqual({ label: 'Tax Year', value: '2025' });
    const withoutANounTheBarNamesTheRecords = periodBarOf({
      ...summary,
      unconverted: { count: 1, currencies: ['PLN'] },
    });
    expect(withoutANounTheBarNamesTheRecords?.unconverted).toEqual({
      count: 1,
      currencies: ['PLN'],
      onOpenCurrencies: undefined,
    });
  });

  it('is nothing until there is a summary', () => {
    expect(periodBarOf(undefined)).toBeNull();
    expect(periodBarOf(null)).toBeNull();
  });
});

describe('monthBars', () => {
  it('names the twelve months and takes a missing month as zero', () => {
    const bars = monthBars([10, 20]);

    expect(bars).toHaveLength(12);
    expect(bars[0]).toEqual({ label: 'Jan', amount: 10 });
    expect(bars[1]).toEqual({ label: 'Feb', amount: 20 });
    expect(bars[11]).toEqual({ label: 'Dec', amount: 0 });
  });
});

describe('recordsNote', () => {
  it('gives the count and the average of the records', () => {
    expect(recordsNote(4, 'expense', 500, '€')).toBe('4 expenses · Avg 125.00 €');
  });

  it('leaves the average out when there are no records', () => {
    expect(recordsNote(0, 'expense', 0, '€')).toBe('0 expenses');
  });
});
