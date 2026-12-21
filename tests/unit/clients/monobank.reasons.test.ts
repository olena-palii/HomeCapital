import { describe, it, expect, vi, afterEach } from 'vitest';
import { MonobankClient } from '@services/clients/banks/monobank';
import { resetQueues } from '@services/clients/queue';
import { expectClientError } from '../helpers';

afterEach(() => {
  vi.unstubAllGlobals();
  resetQueues();
});

describe('MonobankClient refusals', () => {
  it('MonobankClient fails an answer of another shape as a request error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('{"name":1}', { status: 200 }))),
    );
    const err = await expectClientError(new MonobankClient().client({ owner: 'o', token: 't' }));
    expect(err.kind).toBe('client');
  });
});
