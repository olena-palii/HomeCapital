import { describe, it, expect, vi, afterEach } from 'vitest';
import { YahooClient } from '@services/clients/stocks/yahoo';
import { resetQueues } from '@services/clients/queue';

const DAY_SECONDS = 86_400;

function chart(timestamp: number[] | undefined, close: (number | null)[] | undefined) {
  return {
    chart: {
      result: [
        {
          meta: { currency: 'USD', exchangeTimezoneName: 'America/New_York' },
          ...(timestamp ? { timestamp } : {}),
          indicators: { quote: [close ? { close } : {}] },
        },
      ],
      error: null,
    },
  };
}

function stub(body: unknown) {
  const fetchMock = vi.fn((url: string) => {
    void url;
    return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
  resetQueues();
});

describe('YahooClient reasons', () => {
  it('a range without trading has no timestamps and no closes, and reads as no closes', async () => {
    stub(chart(undefined, undefined));
    const answer = await new YahooClient().fetchCloses('VT', '2025-03-08', '2025-03-09');
    expect(answer).toEqual({ currency: 'USD', closes: [] });
  });

  it('a close is read to 7 significant digits, since Yahoo stores prices as 32-bit floats', async () => {
    stub(chart([1741613400], [116.30000305175781]));
    const answer = await new YahooClient().fetchCloses('VT', '2025-03-10', '2025-03-10');
    expect(answer.closes).toEqual([{ date: '2025-03-10', close: 116.3 }]);
  });

  it('asks a day more on each side, since a timestamp is the start of a trading day in the exchange time zone', async () => {
    const fetchMock = stub(chart([], []));
    await new YahooClient().fetchCloses('VT', '2025-03-10', '2025-03-12');
    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(Number(url.searchParams.get('period1'))).toBe(Date.parse('2025-03-10T00:00:00Z') / 1000 - DAY_SECONDS);
    expect(Number(url.searchParams.get('period2'))).toBe(Date.parse('2025-03-12T00:00:00Z') / 1000 + 2 * DAY_SECONDS);
  });
});
