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

    const { rows } = unwrap(reports.trends({ currency: 'EUR', from: 2023, to: 2025 }));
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

  it('computes growth from the first whole year above 0 to the latest whole year, null without two, and marks current year partial', () => {
    const { reports, black, wallet, balance } = capitalSetup();
    balance(black.id, '2023-12-31', 1000);
    balance(black.id, '2024-12-31', 1500);
    balance(wallet.id, '2024-12-31', 200);
    balance(black.id, '2025-03-10', 3000);

    const { rows } = unwrap(
      reports.trends({
        currency: 'EUR',
        from: 2022,
        to: 2025,
        current_period: { from: '2025-01-01', to: '2025-03-15' },
      }),
    );
    const byKey = Object.fromEntries(rows.map((row) => [row.key, row]));
    const [netWorth2023, netWorth2024] = [1000, 1500 + 200];
    expect(byKey.net_worth.growth_percent).toBeCloseTo(((netWorth2024 - netWorth2023) / netWorth2023) * 100, 9);
    expect(byKey.net_worth.points[3]).toEqual({ year: 2025, amount: 3200, partial: true });
    const investmentsWithNoYearAbove0 = byKey.investments;
    expect(investmentsWithNoYearAbove0.growth_percent).toBeNull();
    const cashAbove0OnlyIn2024 = byKey.cash;
    expect(cashAbove0OnlyIn2024.growth_percent).toBeNull();
  });
});
