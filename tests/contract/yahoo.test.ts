import { describe, it, expect } from 'vitest';
import { YahooClient } from '@services/clients/stocks/yahoo';

/** Talks to the real Yahoo Finance chart endpoint with one tiny request. Run with `npm run test:contract`. */
describe('Yahoo contract', () => {
  it('VT has closes in USD for a week of 2025', async () => {
    const { currency, closes } = await new YahooClient().fetchCloses('VT', '2025-03-10', '2025-03-16');
    expect(currency).toBe('USD');
    expect(closes.map((c) => c.date)).toEqual(['2025-03-10', '2025-03-11', '2025-03-12', '2025-03-13', '2025-03-14']);
    expect(closes[0].close).toBe(116.3);
  });
});
