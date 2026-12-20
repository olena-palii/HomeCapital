import { describe, it, expect } from 'vitest';
import { RequestQueue } from '@services/clients/queue';

describe('RequestQueue reasons', () => {
  it('a failed request does not stop the requests queued after it; its caller still gets the error', async () => {
    const queue = new RequestQueue(() => 0);
    const failed = queue.run('a', () => Promise.reject(new Error('boom')));
    const next = queue.run('b', () => Promise.resolve('ok'));
    await expect(failed).rejects.toThrow('boom');
    expect(await next).toBe('ok');
  });
});
