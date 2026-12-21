import { describe, it, expect, vi, afterEach } from 'vitest';
import { z } from 'zod';
import { httpGet, queueRequest } from '@services/clients/http';
import { setOnlineCheck } from '@services/clients/network';
import { resetQueues } from '@services/clients/queue';
import { expectClientError } from '../helpers';

function stubFetch(impl: () => Promise<Response>) {
  const fetchMock = vi.fn(impl);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const URL = 'https://example.test/x';
const POST = { method: 'POST' };
const OPTIONS = { timeoutMs: 1000, json: true };

afterEach(() => {
  vi.unstubAllGlobals();
  setOnlineCheck(() => true);
  resetQueues();
});

describe('httpRequest', () => {
  it('httpRequest returns parsed JSON for a 2xx response by default', async () => {
    stubFetch(() => Promise.resolve(new Response('[{"a":1}]', { status: 200 })));
    expect(await queueRequest(URL, POST, OPTIONS)).toEqual([{ a: 1 }]);
  });

  it('httpRequest returns the raw response when json is false', async () => {
    stubFetch(() => Promise.resolve(new Response('hello', { status: 200 })));
    const res = (await queueRequest(URL, POST, { ...OPTIONS, json: false })) as Response;
    expect(await res.text()).toBe('hello');
  });

  it('httpRequest classifies an invalid JSON body as client', async () => {
    stubFetch(() => Promise.resolve(new Response('<html>oops</html>', { status: 200 })));
    const err = await expectClientError(queueRequest(URL, POST, OPTIONS));
    expect(err.kind).toBe('client');
  });

  it('httpRequest rejects as offline without sending while the OS reports no network', async () => {
    const fetchMock = stubFetch(() => Promise.resolve(new Response('[]', { status: 200 })));
    setOnlineCheck(() => false);
    const err = await expectClientError(queueRequest(URL, POST, OPTIONS));
    expect(err.kind).toBe('offline');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('httpRequest classifies network failure and timeout as unreachable', async () => {
    stubFetch(() => Promise.reject(new TypeError('fetch failed')));
    const networkErr = await expectClientError(queueRequest(URL, POST, OPTIONS));
    expect(networkErr.kind).toBe('unreachable');
    resetQueues();
    stubFetch(() => Promise.reject(new DOMException('The operation was aborted due to timeout', 'TimeoutError')));
    const timeoutErr = await expectClientError(queueRequest(URL, POST, OPTIONS));
    expect(timeoutErr.kind).toBe('unreachable');
  });

  it('httpRequest classifies 429 as throttled with throttleWaitMs from Retry-After', async () => {
    stubFetch(() => Promise.resolve(new Response('', { status: 429, headers: { 'Retry-After': '30' } })));
    const err = await expectClientError(queueRequest(URL, POST, OPTIONS));
    expect.soft(err.kind).toBe('throttled');
    expect.soft(err.throttleWaitMs).toBe(30_000);
    resetQueues();
    stubFetch(() => Promise.resolve(new Response('', { status: 429 })));
    const noHeaderErr = await expectClientError(queueRequest(URL, POST, OPTIONS));
    expect.soft(noHeaderErr.kind).toBe('throttled');
    expect.soft(noHeaderErr.throttleWaitMs).toBe(undefined);
  });

  it('httpRequest reads a Retry-After date as the time left until it, or 0 once it has passed', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-09T12:00:00Z'));
    try {
      stubFetch(() =>
        Promise.resolve(new Response('', { status: 429, headers: { 'Retry-After': 'Fri, 09 Oct 2026 12:00:30 GMT' } })),
      );
      const err = await expectClientError(queueRequest(URL, POST, OPTIONS));
      expect.soft(err.kind).toBe('throttled');
      expect.soft(err.throttleWaitMs).toBe(30_000);
      resetQueues();
      stubFetch(() =>
        Promise.resolve(new Response('', { status: 429, headers: { 'Retry-After': 'Fri, 09 Oct 2026 11:59:00 GMT' } })),
      );
      const pastErr = await expectClientError(queueRequest(URL, POST, OPTIONS));
      expect.soft(pastErr.kind).toBe('throttled');
      expect.soft(pastErr.throttleWaitMs).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('httpRequest classifies 500 as client and 501-599 as server', async () => {
    for (const [status, kind] of [
      [500, 'client'],
      [501, 'server'],
      [503, 'server'],
      [599, 'server'],
    ] as const) {
      resetQueues();
      stubFetch(() => Promise.resolve(new Response('', { status })));
      const err = await expectClientError(queueRequest(URL, POST, OPTIONS));
      expect(err.kind).toBe(kind);
    }
  });

  it('httpRequest classifies any other non-2xx status as client', async () => {
    for (const status of [301, 400, 404]) {
      resetQueues();
      stubFetch(() => Promise.resolve(new Response('', { status })));
      const err = await expectClientError(queueRequest(URL, POST, OPTIONS));
      expect(err.kind).toBe('client');
    }
  });

  it('httpRequest shares one call between identical concurrent requests', async () => {
    const fetchMock = stubFetch(() => Promise.resolve(new Response('[{"a":1}]', { status: 200 })));
    const results = await Promise.all([queueRequest(URL, POST, OPTIONS), queueRequest(URL, POST, OPTIONS)]);
    expect(results).toEqual([[{ a: 1 }], [{ a: 1 }]]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('httpRequest retries a failed request immediately only when retries is set', async () => {
    let calls = 0;
    const fetchMock = stubFetch(() =>
      Promise.resolve(
        ++calls % 2 === 1 ? new Response('', { status: 503 }) : new Response('[{"a":1}]', { status: 200 }),
      ),
    );
    expect(await queueRequest(URL, POST, { ...OPTIONS, retries: 1 })).toEqual([{ a: 1 }]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    resetQueues();
    fetchMock.mockClear();
    const err = await expectClientError(queueRequest(URL, { method: 'GET' }, OPTIONS));
    expect(err.kind).toBe('server');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('httpRequest makes no call to a server while its queue waits after a failure', async () => {
    stubFetch(() => Promise.reject(new TypeError('fetch failed')));
    const err = await expectClientError(queueRequest(URL, POST, OPTIONS));
    expect(err.kind).toBe('unreachable');
    const fetchMock = stubFetch(() => Promise.resolve(new Response('[]', { status: 200 })));
    const cooldownErr = await expectClientError(queueRequest('https://example.test/other', POST, OPTIONS));
    expect(cooldownErr.kind).toBe('cooldown');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('httpGet', () => {
  it('httpGet sends a GET request and returns parsed JSON', async () => {
    const fetchMock = stubFetch(() => Promise.resolve(new Response('[{"a":1}]', { status: 200 })));
    expect(await httpGet(URL, OPTIONS)).toEqual([{ a: 1 }]);
    expect(fetchMock).toHaveBeenCalledWith(URL, expect.objectContaining({ method: 'GET' }));
  });

  it('httpGet retries a failed request once immediately; other methods do not retry', async () => {
    let calls = 0;
    const fetchMock = stubFetch(() =>
      Promise.resolve(++calls === 1 ? new Response('', { status: 503 }) : new Response('[{"a":1}]', { status: 200 })),
    );
    expect(await httpGet(URL, OPTIONS)).toEqual([{ a: 1 }]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    resetQueues();
    calls = 0;
    fetchMock.mockClear();
    const err = await expectClientError(queueRequest(URL, POST, OPTIONS));
    expect(err.kind).toBe('server');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('httpGet works without options and parses JSON by default', async () => {
    stubFetch(() => Promise.resolve(new Response('[{"a":1}]', { status: 200 })));
    expect(await httpGet(URL)).toEqual([{ a: 1 }]);
  });

  it('httpGet returns the body validated by schema', async () => {
    stubFetch(() => Promise.resolve(new Response('[{"a":1,"extra":true}]', { status: 200 })));
    expect(await httpGet(URL, { schema: z.array(z.object({ a: z.number() })) })).toEqual([{ a: 1 }]);
  });

  it('httpGet rejects a body that does not match schema as client', async () => {
    stubFetch(() => Promise.resolve(new Response('[{"a":"1"}]', { status: 200 })));
    const err = await expectClientError(httpGet(URL, { schema: z.array(z.object({ a: z.number() })) }));
    expect(err.kind).toBe('client');
  });
});

describe('queueRequest owner and interval', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('queueRequest passes the owner and the interval to the queue, and the headers to fetch', async () => {
    vi.useFakeTimers();
    const fetchMock = stubFetch(() => Promise.resolve(new Response('[]', { status: 200 })));
    const init = { headers: { 'X-Token': 'secret' } };
    const options = { owner: 'one', minIntervalMs: 61_000 };
    await queueRequest(`${URL}/a`, init, options);
    const second = queueRequest(`${URL}/b`, init, options);
    await vi.advanceTimersByTimeAsync(60_999);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await second;
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenLastCalledWith(`${URL}/b`, expect.objectContaining(init));
  });
});
