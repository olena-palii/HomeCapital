import { describe, it, expect } from 'vitest';
import { capitalSetup, unwrap, YEAR } from './helpers';

describe('CapitalReportService.summary attribution', () => {
  it('the market gain is the change of the market value of the portfolio less the net invested, and the cash flow the change of the liquid cash plus the net invested; the start plus both is the final net worth', () => {
    const { reports, black, balance, buy, sell, close } = capitalSetup();
    buy(2, 90, { date: '2024-11-10' });
    close('VT', '2024-12-31', 100);
    buy(10, 100, { date: '2025-03-10' });
    sell(2, 110, { date: '2025-09-10' });
    close('VT', '2025-12-31', 120);
    balance(black.id, '2024-12-31', 5000);
    balance(black.id, '2025-12-31', 6000);
    const summary = unwrap(reports.summary(YEAR));
    expect(summary.attribution).toEqual({
      start: 5200,
      cash_flow: 1780,
      market_gain: 220,
      final: 7200,
      net_invested: 780,
    });
    const { start, cash_flow, market_gain, final } = summary.attribution;
    expect(start + cash_flow + market_gain).toBe(final);
    expect(final).toBe(summary.end.net_worth);
  });

  it('money moved from an account into stocks changes neither the cash flow nor the market gain', () => {
    const { reports, black, balance, buy, close } = capitalSetup();
    balance(black.id, '2024-12-31', 5000);
    buy(10, 100);
    balance(black.id, '2025-12-31', 4000);
    close('VT', '2025-12-31', 100);
    expect(unwrap(reports.summary(YEAR)).attribution).toEqual({
      start: 5000,
      cash_flow: 0,
      market_gain: 0,
      final: 5000,
      net_invested: 1000,
    });
  });
});
