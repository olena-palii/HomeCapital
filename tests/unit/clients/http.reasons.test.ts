import { describe, it, expect, vi, afterEach } from 'vitest';
import { queueRequest } from '@services/clients/http';
import { resetQueues } from '@services/clients/queue';
import { expectClientError } from '../helpers';

const URL = 'https://example.test/x';
const POST = { method: 'POST' };

afterEach(() => {
  vi.unstubAllGlobals();
  resetQueues();
});

describe('httpRequest reasons', () => {
  it('a 500 is a client error: third-party APIs answer 500 for what should be a 4xx, so the service is not down', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('', { status: 500 })));
    const err = await expectClientError(queueRequest(URL, POST));
    expect(err.kind).toBe('client');
  });

  it('an empty Retry-After gives no wait, since Number() would read an empty header as 0 seconds', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('', { status: 429, headers: { 'Retry-After': '' } })));
    const err = await expectClientError(queueRequest(URL, POST));
    expect(err.kind).toBe('throttled');
    expect(err.throttleWaitMs).toBe(undefined);
  });
});
