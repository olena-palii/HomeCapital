import { describe, it, expect } from 'vitest';
import { investmentSetup, unwrap, YEAR } from './helpers';

describe('InvestmentReportService.currencyMix', () => {
  it('has the market value per trading currency of the stocks, largest first, with share and the number of stocks', () => {
    const { reports, buy, close, stock, rate } = investmentSetup();
    buy(10, 100);
    buy(5, 100, { stock: 'AAA' });
    buy(1, 100, { stock: 'BBB' });
    buy(1, 100, { stock: 'NEW' });
    stock('VT', { currency: 'USD' });
    stock('AAA', { currency: 'EUR' });
    stock('BBB', { currency: 'USD' });
    rate('2025-12-31', 'USD', 'EUR', 0.5);
    close('VT', '2025-12-31', 200);
    close('AAA', '2025-12-31', 100);
    close('BBB', '2025-12-31', 100);
    expect(unwrap(reports.currencyMix(YEAR))).toEqual({
      as_of: '2025-12-31',
      rows: [
        { currency: 'USD', market_value: 1050, percent: (1050 / 1550) * 100, stocks: 2 },
        { currency: 'EUR', market_value: 500, percent: (500 / 1550) * 100, stocks: 1 },
        { currency: null, market_value: 0, percent: 0, stocks: 1 },
      ],
    });
  });
});
