import { describe, it, expect } from 'vitest';
import { capitalSetup, unwrap } from './helpers';

describe('CapitalReportService.trends', () => {
  it('has net_worth, investments, liquid_cash, and cash in order, each with a point per year, oldest first', () => {
    const { reports, black, wallet, balance, buy, close } = capitalSetup();
    balance(black.id, '2023-12-31', 1000);
    balance(wallet.id, '2023-12-31', 200);
    buy(5, 100, { date: '2023-06-10' });
    close('VT', '2023-12-29', 100);
    balance(black.id, '2024-12-31', 1500);
    close('VT', '2024-12-31', 120);
    balance(black.id, '2025-12-31', 2000);
    balance(wallet.id, '2025-12-31', 300);
    close('VT', '2025-12-31', 150);

    const { rows } = unwrap(reports.trends({ currency: 'EUR', from: 2023, to: 2025, selected_year: 2025 }));
    expect(rows.map((row) => row.key)).toEqual(['net_worth', 'investments', 'liquid_cash', 'cash']);
    expect(rows[0].points).toEqual([
      { year: 2023, amount: 1700, partial: false },
      { year: 2024, amount: 2300, partial: false },
      { year: 2025, amount: 3050, partial: false },
    ]);
    expect(rows[1].points).toEqual([
      { year: 2023, amount: 500, partial: false },
      { year: 2024, amount: 600, partial: false },
      { year: 2025, amount: 750, partial: false },
    ]);
    expect(rows[2].points).toEqual([
      { year: 2023, amount: 1200, partial: false },
      { year: 2024, amount: 1700, partial: false },
      { year: 2025, amount: 2300, partial: false },
    ]);
    expect(rows[3].points).toEqual([
      { year: 2023, amount: 200, partial: false },
      { year: 2024, amount: 200, partial: false },
      { year: 2025, amount: 300, partial: false },
    ]);
  });

  it('compares the selected year with the year before, without a percent after a year not above 0', () => {
    const { reports, black, wallet, balance } = capitalSetup();
    balance(black.id, '2023-12-31', 1000);
    balance(black.id, '2024-12-31', 1500);
    balance(wallet.id, '2024-12-31', 200);
    balance(black.id, '2025-03-10', 3000);
    const rowsOf = (selected_year: number) =>
      Object.fromEntries(
        unwrap(
          reports.trends({
            currency: 'EUR',
            from: 2022,
            to: 2025,
            current_period: { from: '2025-01-01', to: '2025-03-15' },
            selected_year,
          }),
        ).rows.map((row) => [row.key, row]),
      );

    const middle = rowsOf(2024);
    expect(middle.net_worth.growth_percent).toBeCloseTo(70);
    expect(middle.investments.growth_percent).toBeNull();
    expect(middle.cash.growth_percent, 'cash was 0 in 2023').toBeNull();
    const inProgress = rowsOf(2025);
    expect(inProgress.net_worth.growth_percent).toBeCloseTo(((3200 - 1700) / 1700) * 100);
    expect(inProgress.net_worth.points[3]).toEqual({ year: 2025, amount: 3200, partial: true });
    expect(rowsOf(2023).net_worth.growth_percent, 'net worth was 0 in 2022').toBeNull();
    expect(Object.values(rowsOf(2022)).map((row) => row.growth_percent)).toEqual(Array(4).fill(null));
  });
});
