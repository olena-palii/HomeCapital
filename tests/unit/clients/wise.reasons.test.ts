import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { WiseClient } from '@services/clients/banks/wise';
import { BankAnswerIncomplete } from '@services/clients/banks/client';
import { resetQueues } from '@services/clients/queue';
import { expectClientError } from '../helpers';

const SESSION = { owner: 'o', token: 't' };
const FROM = 1_700_000_000;
const TO = 1_700_100_000;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  resetQueues();
});

const stubPages = (cursorOf: (call: number) => string | null) => {
  let call = 0;
  const fetchMock = vi.fn(() => {
    call += 1;
    return Promise.resolve(new Response(JSON.stringify({ cursor: cursorOf(call), activities: [] }), { status: 200 }));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

async function failureOf(request: Promise<unknown>) {
  const settled = request.catch((e: unknown) => e);
  await vi.runAllTimersAsync();
  return settled;
}

describe('WiseClient refusals', () => {
  it('WiseClient fails a cursor that repeats as an incomplete answer', async () => {
    stubPages(() => 'same');
    const failure = await failureOf(new WiseClient().operations(SESSION, '2', FROM, TO));
    expect(failure).toBeInstanceOf(BankAnswerIncomplete);
  });

  it('WiseClient fails more pages than the most allowed as an incomplete answer', async () => {
    const fetchMock = stubPages((call) => `cursor-${call}`);
    const failure = await failureOf(new WiseClient().operations(SESSION, '2', FROM, TO));
    expect(failure).toBeInstanceOf(BankAnswerIncomplete);
    expect(fetchMock).toHaveBeenCalledTimes(200);
  });

  it('WiseClient fails an answer of another shape as a request error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('{"name":1}', { status: 200 }))),
    );
    const request = expectClientError(new WiseClient().client(SESSION));
    await vi.runAllTimersAsync();
    expect((await request).kind).toBe('client');
  });
});
