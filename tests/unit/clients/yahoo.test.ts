import { describe, it, expect, vi, afterEach } from 'vitest';
import { YahooClient } from '@services/clients/stocks/yahoo';
import { StockNotFound } from '@services/clients/stocks/client';
import { resetQueues } from '@services/clients/queue';
import { expectClientError } from '../helpers';

/** A chart answer of VT for 2025-03-10 to 2025-03-12, shaped like the real one, with the fields the client ignores cut. */
const CHART = {
  chart: {
    result: [
      {
        meta: { currency: 'USD', symbol: 'VT', exchangeTimezoneName: 'America/New_York', gmtoffset: -18000 },
        // 2025-03-09 13:30 UTC is still a day before the range; the market opens at 09:30 New York time.
        timestamp: [1741527000, 1741613400, 1741699800, 1741786200],
        indicators: {
          quote: [{ close: [115.5, 116.30000305175781, null, 116.45999908447266], open: [1, 2, 3, 4] }],
          adjclose: [{ adjclose: [1, 2, 3, 4] }],
        },
      },
    ],
    error: null,
  },
};

function stub(status: number, body: unknown) {
  const fetchMock = vi.fn((url: string) => {
    void url;
    return Promise.resolve(new Response(JSON.stringify(body), { status }));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
  resetQueues();
});

describe('YahooClient', () => {
  it('parses the chart answer into the currency and one close per day', async () => {
    stub(200, CHART);
    const answer = await new YahooClient().fetchCloses('VT', '2025-03-10', '2025-03-12');
    expect(answer).toEqual({
      currency: 'USD',
      closes: [
        { date: '2025-03-10', close: 116.3 },
        { date: '2025-03-12', close: 116.46 },
      ],
    });
  });

  it('rounds a close to 6 decimals and sends the ticker as stored', async () => {
    const result = CHART.chart.result[0];
    const fetchMock = stub(200, {
      chart: {
        result: [{ ...result, timestamp: [1741613400], indicators: { quote: [{ close: [0.12345678] }] } }],
        error: null,
      },
    });
    const answer = await new YahooClient().fetchCloses('VOW3.DE', '2025-03-10', '2025-03-12');
    expect(answer.closes).toEqual([{ date: '2025-03-10', close: 0.123457 }]);
    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(`${url.origin}${url.pathname}`).toBe('https://query1.finance.yahoo.com/v8/finance/chart/VOW3.DE');
    expect(url.searchParams.get('interval')).toBe('1d');
  });

  it('the same unknown ticker asked again during the cooldown of its answer is still StockNotFound', async () => {
    stub(404, { chart: { result: null, error: { code: 'Not Found' } } });
    const client = new YahooClient();
    await client.fetchCloses('NOPE', '2025-03-10', '2025-03-12').catch(() => undefined);
    const again = await client.fetchCloses('NOPE', '2025-03-10', '2025-03-12').catch((e: unknown) => e);
    expect(again).toBeInstanceOf(StockNotFound);
  });

  it('a failure of the source is a client error of its kind', async () => {
    stub(503, {});
    const err = await expectClientError(new YahooClient().fetchCloses('VT', '2025-03-10', '2025-03-12'));
    expect(err.kind).toBe('server');
  });

  it('an answer that says the ticker is unknown throws StockNotFound; an unexpected shape is a request error', async () => {
    stub(404, {
      chart: { result: null, error: { code: 'Not Found', description: 'No data found, symbol may be delisted' } },
    });
    const unknown = await new YahooClient().fetchCloses('NOPE', '2025-03-10', '2025-03-12').catch((e: unknown) => e);
    expect(unknown).toBeInstanceOf(StockNotFound);

    const result = CHART.chart.result[0];
    const bad: unknown[] = [
      { chart: { result: [], error: null } },
      { chart: { result: [{ ...result, meta: { symbol: 'VT' } }], error: null } },
      { chart: { result: [{ ...result, indicators: { quote: [{ close: ['116.3'] }] } }], error: null } },
    ];
    for (const body of bad) {
      resetQueues(); // a client error blocks the same request until restart
      stub(200, body);
      const err = await expectClientError(new YahooClient().fetchCloses('VT', '2025-03-10', '2025-03-12'));
      expect(err.kind).toBe('client');
    }
  });
});
