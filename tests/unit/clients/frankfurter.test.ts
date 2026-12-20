import { describe, it, expect, vi, afterEach } from 'vitest';
import { FrankfurterClient } from '@services/clients/rates/frankfurter';
import { resetQueues } from '@services/clients/queue';
import { expectClientError } from '../helpers';

const restartAsAClientErrorBlocksTheSameRequest = resetQueues;

function stubJson(body: unknown) {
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

describe('FrankfurterClient', () => {
  it('FrankfurterClient requests rates with base, quotes, from, and to', async () => {
    const fetchMock = stubJson([]);
    await new FrankfurterClient().fetchRates('EUR', ['USD', 'CZK'], '2026-01-01', '2026-01-31');
    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(`${url.origin}${url.pathname}`).toBe('https://api.frankfurter.dev/v2/rates');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      base: 'EUR',
      quotes: 'USD,CZK',
      from: '2026-01-01',
      to: '2026-01-31',
    });
  });

  it('FrankfurterClient maps the response to FetchedRate rows', async () => {
    stubJson([
      { date: '2026-01-02', base: 'EUR', quote: 'USD', rate: 1.1721 },
      { date: '2026-01-02', base: 'EUR', quote: 'CZK', rate: 24.3 },
    ]);
    const rows = await new FrankfurterClient().fetchRates('EUR', ['USD', 'CZK'], '2026-01-01', '2026-01-05');
    expect(rows).toEqual([
      { date: '2026-01-02', from: 'EUR', to: 'USD', rate: 1.1721 },
      { date: '2026-01-02', from: 'EUR', to: 'CZK', rate: 24.3 },
    ]);
  });

  it('FrankfurterClient keeps the latest row before from per pair, and drops older rows and rows after to', async () => {
    stubJson([
      { date: '2025-12-30', base: 'EUR', quote: 'USD', rate: 1.174 },
      { date: '2025-12-31', base: 'EUR', quote: 'USD', rate: 1.175 },
      { date: '2025-12-29', base: 'EUR', quote: 'CZK', rate: 24.1 },
      { date: '2026-01-02', base: 'EUR', quote: 'USD', rate: 1.1721 },
      { date: '2026-01-06', base: 'EUR', quote: 'USD', rate: 1.1707 },
    ]);
    const rows = await new FrankfurterClient().fetchRates('EUR', ['USD', 'CZK'], '2026-01-01', '2026-01-05');
    expect(rows.map((r) => `${r.date} ${r.to}`)).toEqual(['2025-12-31 USD', '2025-12-29 CZK', '2026-01-02 USD']);
  });

  it('FrankfurterClient drops rows for a base or quote that was not requested', async () => {
    stubJson([
      { date: '2026-01-02', base: 'EUR', quote: 'USD', rate: 1.1721 },
      { date: '2026-01-02', base: 'EUR', quote: 'GBP', rate: 0.87 },
      { date: '2026-01-02', base: 'USD', quote: 'EUR', rate: 0.853 },
    ]);
    const rows = await new FrankfurterClient().fetchRates('EUR', ['USD'], '2026-01-01', '2026-01-05');
    expect(rows.map((r) => `${r.from}-${r.to}`)).toEqual(['EUR-USD']);
  });

  it('FrankfurterClient rejects valid JSON in an unexpected shape as a client error', async () => {
    const good = { date: '2026-01-02', base: 'EUR', quote: 'USD', rate: 1.17 };
    const bad: unknown[] = [
      { error: 'not found' },
      [{ date: '2026-01-02', base: 'EUR', quote: 'USD' }],
      [{ ...good, rate: '1.17' }],
      [{ ...good, rate: 0 }],
      [{ ...good, date: '02.01.2026' }],
    ];
    for (const body of bad) {
      restartAsAClientErrorBlocksTheSameRequest();
      stubJson(body);
      const err = await expectClientError(
        new FrankfurterClient().fetchRates('EUR', ['USD'], '2026-01-01', '2026-01-05'),
      );
      expect(err.kind).toBe('client');
    }
    resetQueues();
    stubJson([{ ...good, providers: ['ECB'] }]);
    await expect(new FrankfurterClient().fetchRates('EUR', ['USD'], '2026-01-01', '2026-01-05')).resolves.toHaveLength(
      1,
    );
  });
});
