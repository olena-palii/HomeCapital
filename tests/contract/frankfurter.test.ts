import { describe, it, expect } from 'vitest';
import { FrankfurterClient } from '@services/clients/rates/frankfurter';

/** Talks to the real Frankfurter API with one tiny request. Run with `npm run test:contract`. */
describe('Frankfurter contract', () => {
  it('Frankfurter returns one EUR to USD rate for 2025-01-02 through FrankfurterClient', async () => {
    const rows = await new FrankfurterClient().fetchRates('EUR', ['USD'], '2025-01-02', '2025-01-02');
    expect(rows).toEqual([{ date: '2025-01-02', from: 'EUR', to: 'USD', rate: expect.any(Number) as number }]);
    expect(rows[0].rate).toBeGreaterThan(0);
  });
});
