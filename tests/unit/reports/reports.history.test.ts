import { describe, it, expect } from 'vitest';
import { newReportServices, categoryId, spend, unwrap } from './helpers';

describe('ExpenseReportService.history', () => {
  it('returns one point per year from the first to the last year, oldest first, with its amounts and YoY %', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    const rent = categoryId(services, 'Rent');
    spend(services, food, '2025-03-10', 100, { mandatory: true, regular: false });
    spend(services, rent, '2025-04-10', 900, { mandatory: false, regular: true });
    spend(services, food, '2026-03-10', 50, { mandatory: true, regular: true });
    expect(unwrap(services.reports.history({ currency: 'UAH', from: 2025, to: 2026 }))).toEqual([
      {
        year: 2025,
        total: 1000,
        mandatory: 100,
        non_mandatory: 900,
        regular: 900,
        non_regular: 100,
        yoy_percent: null,
        partial: false,
        annualized: null,
      },
      {
        year: 2026,
        total: 50,
        mandatory: 50,
        non_mandatory: 0,
        regular: 50,
        non_regular: 0,
        yoy_percent: -95,
        partial: false,
        annualized: null,
      },
    ]);
  });

  it('returns zero amounts for a year without expenses and null yoy_percent after a zero year', () => {
    const services = newReportServices();
    const food = categoryId(services);
    spend(services, food, '2023-06-10', 10);
    spend(services, food, '2025-06-10', 10);
    const points = unwrap(services.reports.history({ currency: 'UAH', from: 2023, to: 2025 }));
    expect(points.map((p) => p.year)).toEqual([2023, 2024, 2025]);
    expect(points[1]).toEqual({
      year: 2024,
      total: 0,
      mandatory: 0,
      non_mandatory: 0,
      regular: 0,
      non_regular: 0,
      yoy_percent: -100,
      partial: false,
      annualized: null,
    });
    expect(points[2].yoy_percent).toBeNull();
  });

  it('leaves out expenses of years outside the range', () => {
    const services = newReportServices();
    const food = categoryId(services);
    spend(services, food, '2024-12-31', 100);
    spend(services, food, '2025-01-01', 50);
    spend(services, food, '2026-01-01', 25);
    expect(unwrap(services.reports.history({ currency: 'UAH', from: 2025, to: 2025 }))).toEqual([
      {
        year: 2025,
        total: 50,
        mandatory: 0,
        non_mandatory: 50,
        regular: 0,
        non_regular: 50,
        yoy_percent: null,
        partial: false,
        annualized: null,
      },
    ]);
  });

  it('returns a year whose expenses are all unconverted with amounts of 0', () => {
    const services = newReportServices();
    spend(services, categoryId(services), '2024-06-10', 10, { original_currency: 'CZK' });
    expect(unwrap(services.reports.history({ currency: 'UAH', from: 2024, to: 2024 }))).toEqual([
      {
        year: 2024,
        total: 0,
        mandatory: 0,
        non_mandatory: 0,
        regular: 0,
        non_regular: 0,
        yoy_percent: null,
        partial: false,
        annualized: null,
      },
    ]);
  });

  it('marks partial current year and computes annualized run-rate over whole months when current_period ends before Dec 31', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    spend(services, food, '2025-05-10', 1200);
    spend(services, food, '2026-02-10', 900);
    spend(services, food, '2026-10-05', 5000);
    const points = unwrap(
      services.reports.history({
        currency: 'UAH',
        from: 2025,
        to: 2026,
        current_period: { from: '2026-01-01', to: '2026-10-14' },
      }),
    );
    expect(points[0]).toMatchObject({ year: 2025, partial: false, annualized: null, yoy_percent: null });
    expect(points[1]).toMatchObject({
      year: 2026,
      total: 5900,
      partial: true,
      annualized: 1200,
    });
  });

  it('keeps partial false and annualized null when current_period ends on Dec 31', () => {
    const services = newReportServices();
    spend(services, categoryId(services), '2025-05-10', 1200);
    const points = unwrap(
      services.reports.history({
        currency: 'UAH',
        from: 2025,
        to: 2025,
        current_period: { from: '2025-01-01', to: '2025-12-31' },
      }),
    );
    expect(points[0]).toMatchObject({ year: 2025, partial: false, annualized: null });
  });

  it('rejects a first year later than the last year', () => {
    const res = newReportServices().reports.history({ currency: 'UAH', from: 2026, to: 2025 });
    expect(res).toEqual({ ok: false, issues: [{ field: 'from', message: 'Year from cannot be later than year to' }] });
  });

  it('rejects missing and non-integer years', () => {
    const res = newReportServices().reports.history({ currency: 'UAH', to: 2025.5 } as never);
    expect(res).toEqual({
      ok: false,
      issues: [
        { field: 'from', message: 'Year from is required' },
        { field: 'to', message: 'Invalid year to: 2025.5. Expected format: YYYY' },
      ],
    });
  });

  it('rejects a currency that is not default', () => {
    const res = newReportServices().reports.history({ currency: 'PLN', from: 2025, to: 2025 });
    expect(res).toEqual({
      ok: false,
      issues: [{ field: 'currency', message: 'Currency PLN is not a default currency' }],
    });
  });
});
