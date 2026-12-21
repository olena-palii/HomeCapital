import { describe, it, expect, vi, afterEach } from 'vitest';
import { queueRequest } from '@services/clients/http';
import { RequestCancelled, RequestQueue, queueFor, resetQueues } from '@services/clients/queue';
import { ClientError } from '@services/clients/errors';
import { expectClientError } from '../helpers';

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function newQueue() {
  let time = 0;
  const queue = new RequestQueue(() => time);
  return { queue, advance: (ms: number) => (time += ms), now: () => time };
}

afterEach(() => {
  vi.unstubAllGlobals();
  resetQueues();
});

describe('RequestQueue', () => {
  it('queue runs one request at a time in call order', async () => {
    const { queue } = newQueue();
    const started: string[] = [];
    const first = deferred<string>();
    const a = queue.run('a', () => {
      started.push('a');
      return first.promise;
    });
    const b = queue.run('b', () => {
      started.push('b');
      return Promise.resolve('B');
    });
    await Promise.resolve();
    expect(started).toEqual(['a']);
    first.resolve('A');
    expect(await Promise.all([a, b])).toEqual(['A', 'B']);
    expect(started).toEqual(['a', 'b']);
  });

  it('queue gives concurrent callers with the same key the same result from one call', async () => {
    const { queue } = newQueue();
    let calls = 0;
    const fn = () => {
      calls++;
      return Promise.resolve('data');
    };
    const results = await Promise.all([queue.run('k', fn), queue.run('k', fn), queue.run('k', fn)]);
    expect(results).toEqual(['data', 'data', 'data']);
    expect(calls).toBe(1);
  });

  it('queue runs a new call for a key once the previous one settled', async () => {
    const { queue } = newQueue();
    let calls = 0;
    const fn = () => Promise.resolve(++calls);
    expect(await queue.run('k', fn)).toBe(1);
    expect(await queue.run('k', fn)).toBe(2);
  });

  it('queue records no cooldown for an offline error', async () => {
    const { queue } = newQueue();
    const err = await expectClientError(
      queue.run('a', () => Promise.reject(new ClientError('offline', 'No network connection'))),
    );
    expect(err.kind).toBe('offline');
    await expect(queue.run('a', () => Promise.resolve('ok'))).resolves.toBe('ok');
  });

  it('queue blocks all calls with a cooldown of 2s, 30s, 5m, then 15m after each repeated unreachable or server error', async () => {
    const { queue, advance } = newQueue();
    const ok = () => Promise.resolve('ok');
    const steps = [2_000, 30_000, 5 * 60_000, 15 * 60_000, 15 * 60_000];
    for (const [i, step] of steps.entries()) {
      const kind = i % 2 ? 'server' : 'unreachable';
      const err = await expectClientError(queue.run(`fail${i}`, () => Promise.reject(new ClientError(kind, 'down'))));
      expect(err.kind).toBe(kind);
      advance(step - 1);
      const cooldownErr = await expectClientError(queue.run('other', ok));
      expect(cooldownErr.kind).toBe('cooldown');
      advance(1);
    }
    await expect(queue.run('other', ok)).resolves.toBe('ok');
  });

  it('queue resets the service cooldown after a success', async () => {
    const { queue, advance } = newQueue();
    const ok = () => Promise.resolve('ok');
    const down = () => Promise.reject(new ClientError('server', '503'));
    await expect(queue.run('a', down)).rejects.toThrow();
    advance(2_000);
    await expect(queue.run('a', down)).rejects.toThrow();
    advance(30_000);
    await expect(queue.run('b', ok)).resolves.toBe('ok');
    await expect(queue.run('a', down)).rejects.toThrow();
    advance(2_000);
    await expect(queue.run('b', ok)).resolves.toBe('ok');
  });

  it('queue blocks all calls for Retry-After after a throttled error, or 15 minutes without it', async () => {
    const ok = () => Promise.resolve('ok');
    const withHeader = newQueue();
    const throttledErr = await expectClientError(
      withHeader.queue.run('a', () => Promise.reject(new ClientError('throttled', '429', 30_000))),
    );
    expect(throttledErr.kind).toBe('throttled');
    withHeader.advance(29_999);
    const withHeaderCooldownErr = await expectClientError(withHeader.queue.run('b', ok));
    expect(withHeaderCooldownErr.kind).toBe('cooldown');
    withHeader.advance(1);
    await expect(withHeader.queue.run('b', ok)).resolves.toBe('ok');

    const without = newQueue();
    await expect(without.queue.run('a', () => Promise.reject(new ClientError('throttled', '429')))).rejects.toThrow();
    without.advance(15 * 60_000 - 1);
    const withoutCooldownErr = await expectClientError(without.queue.run('b', ok));
    expect(withoutCooldownErr.kind).toBe('cooldown');
    without.advance(1);
    await expect(without.queue.run('b', ok)).resolves.toBe('ok');
  });

  it('queue throttle wait leaves the service and URL cooldowns unchanged', async () => {
    const { queue, advance } = newQueue();
    const ok = () => Promise.resolve('ok');
    await expect(queue.run('k', () => Promise.reject(new ClientError('client', '400')))).rejects.toThrow();
    advance(2_000);
    await expect(queue.run('a', () => Promise.reject(new ClientError('server', '503')))).rejects.toThrow();
    advance(2_000);
    await expect(queue.run('t', () => Promise.reject(new ClientError('throttled', '429', 10_000)))).rejects.toThrow();
    const throttleCooldownErr = await expectClientError(queue.run('b', ok));
    expect(throttleCooldownErr.kind).toBe('cooldown');
    advance(10_000);
    const cooldownOfASecondFailureInARow = 30_000;
    await expect(queue.run('k', () => Promise.reject(new ClientError('client', '400')))).rejects.toThrow();
    advance(cooldownOfASecondFailureInARow - 1);
    const keyCooldownErr = await expectClientError(queue.run('k', ok));
    expect(keyCooldownErr.kind).toBe('cooldown');
    advance(1);
    await expect(queue.run('a', () => Promise.reject(new ClientError('server', '503')))).rejects.toThrow();
    advance(cooldownOfASecondFailureInARow - 1);
    const serviceCooldownErr = await expectClientError(queue.run('b', ok));
    expect(serviceCooldownErr.kind).toBe('cooldown');
  });

  it('queue retries a failed request immediately up to the retries count and returns the first success', async () => {
    for (const kind of ['unreachable', 'server', 'client'] as const) {
      const { queue, now } = newQueue();
      const attempts: number[] = [];
      const fn = () => {
        attempts.push(now());
        return attempts.length <= 2 ? Promise.reject(new ClientError(kind, 'failed')) : Promise.resolve('ok');
      };
      await expect(queue.run('a', fn, { retries: 2 })).resolves.toBe('ok');
      expect(attempts).toEqual([0, 0, 0]);
    }
  });

  it('queue rejects with the last failure once the retries are used up', async () => {
    const { queue } = newQueue();
    let calls = 0;
    const fn = () => Promise.reject(new ClientError('server', `fail ${++calls}`));
    const err = await expectClientError(queue.run('a', fn, { retries: 2 }));
    expect.soft(err.kind).toBe('server');
    expect.soft(err.message).toBe('fail 3');
    expect(calls).toBe(3);
  });

  it('queue does not retry without retries, or after a throttled error', async () => {
    const cases = [
      { error: new ClientError('server', '503'), retries: 0 },
      { error: new ClientError('throttled', '429'), retries: 2 },
    ];
    for (const { error, retries } of cases) {
      const { queue } = newQueue();
      let calls = 0;
      const fn = () => {
        calls++;
        return calls === 1 ? Promise.reject(error) : Promise.resolve('ok');
      };
      await expect(queue.run('a', fn, { retries })).rejects.toBe(error);
      expect(calls).toBe(1);
    }
  });

  it('queue blocks only that key with a cooldown of 2s, 30s, 5m, then 15m after each repeated client error', async () => {
    const { queue, advance } = newQueue();
    const ok = () => Promise.resolve('ok');
    const bad = () => Promise.reject(new ClientError('client', '400'));
    const steps = [2_000, 30_000, 5 * 60_000, 15 * 60_000, 15 * 60_000];
    for (const step of steps) {
      const err = await expectClientError(queue.run('a', bad));
      expect(err.kind).toBe('client');
      await expect(queue.run('b', ok)).resolves.toBe('ok');
      advance(step - 1);
      const cooldownErr = await expectClientError(queue.run('a', ok));
      expect(cooldownErr.kind).toBe('cooldown');
      advance(1);
    }
    await expect(queue.run('a', ok)).resolves.toBe('ok');
  });

  it('queue resets a key cooldown after that key succeeds', async () => {
    const { queue, advance } = newQueue();
    const ok = () => Promise.resolve('ok');
    const bad = () => Promise.reject(new ClientError('client', '400'));
    await expect(queue.run('a', bad)).rejects.toThrow();
    advance(2_000);
    await expect(queue.run('a', bad)).rejects.toThrow();
    advance(30_000);
    await expect(queue.run('a', ok)).resolves.toBe('ok');
    await expect(queue.run('a', bad)).rejects.toThrow();
    advance(2_000);
    await expect(queue.run('a', ok)).resolves.toBe('ok');
  });

  it('queue on cooldown rejects immediately as cooldown, with a message naming the end time and the earlier failure, and makes no call', async () => {
    const { queue } = newQueue();
    const failure = new ClientError('unreachable', 'down');
    await expect(queue.run('a', () => Promise.reject(failure))).rejects.toBe(failure);
    let calls = 0;
    const counted = () => Promise.resolve(++calls);
    const results = await Promise.allSettled([queue.run('b', counted), queue.run('c', counted)]);
    for (const r of results) {
      expect(r.status).toBe('rejected');
      const err = (r as PromiseRejectedResult).reason as ClientError;
      expect(err.kind).toBe('cooldown');
      expect(err.message).toMatch(/^On cooldown until \d{2}:\d{2}:\d{2} after an earlier failure: down$/);
    }
    expect(calls).toBe(0);
  });
});

describe('queueFor', () => {
  it('queueFor returns one shared queue for every URL of the same origin', () => {
    expect(queueFor('https://a.test/rates?x=1')).toBe(queueFor('https://a.test/other'));
  });

  it('queueFor keeps a wait on one origin from blocking another', async () => {
    await expect(
      queueFor('https://a.test/x').run('https://a.test/x', () =>
        Promise.reject(new ClientError('unreachable', 'down')),
      ),
    ).rejects.toThrow();
    const err = await expectClientError(
      queueFor('https://a.test/y').run('https://a.test/y', () => Promise.resolve('ok')),
    );
    expect(err.kind).toBe('cooldown');
    await expect(queueFor('https://b.test/y').run('https://b.test/y', () => Promise.resolve('ok'))).resolves.toBe('ok');
  });
});

describe('RequestQueue owners', () => {
  it('queue sends two requests to one address with different owners', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(new Response('[]', { status: 200 })));
    vi.stubGlobal('fetch', fetchMock);
    await Promise.all([
      queueRequest('https://a.test/me', undefined, { owner: 'first' }),
      queueRequest('https://a.test/me', undefined, { owner: 'second' }),
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('queue keeps the cooldown of an address of one owner from the same address of another', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('', { status: 401 }))
      .mockResolvedValue(new Response('[]', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await expectClientError(queueRequest('https://a.test/me', undefined, { owner: 'first' }));
    await expect(queueRequest('https://a.test/me', undefined, { owner: 'second' })).resolves.toEqual([]);
    const err = await expectClientError(queueRequest('https://a.test/me', undefined, { owner: 'first' }));
    expect(err.kind).toBe('cooldown');
  });
});

function newSpacedQueue() {
  let time = 0;
  const waits: number[] = [];
  const queue = new RequestQueue(
    () => time,
    (ms) => {
      waits.push(ms);
      time += ms;
      return Promise.resolve();
    },
  );
  const started: number[] = [];
  const send = () => {
    started.push(time);
    return Promise.resolve('ok');
  };
  return { queue, send, started, waits, advance: (ms: number) => (time += ms) };
}

const spaced = (owner: string) => ({ spacing: { owner, ms: 61_000 } });

describe('RequestQueue spacing', () => {
  it('queue waits until the interval passed since the last request of the owner started', async () => {
    const { queue, send, started, advance } = newSpacedQueue();
    await queue.run('a', send, spaced('one'));
    advance(10_000);
    await queue.run('b', send, spaced('one'));
    expect(started).toEqual([0, 61_000]);
  });

  it('queue does not make another owner wait for the interval of the first', async () => {
    const { queue, send, started, waits } = newSpacedQueue();
    await queue.run('a', send, spaced('one'));
    await queue.run('b', send, spaced('two'));
    expect(started).toEqual([0, 0]);
    expect(waits).toEqual([]);
  });

  it('queue counts a failed request as the last request of its owner', async () => {
    const { queue, send, started, advance } = newSpacedQueue();
    await expect(
      queue.run('a', () => Promise.reject(new ClientError('client', '400')), spaced('one')),
    ).rejects.toThrow();
    advance(1_000);
    await queue.run('b', send, spaced('one'));
    expect(started).toEqual([61_000]);
  });

  it('queue does not send a request that was cancelled while it waited for its turn', async () => {
    const { queue, send, started, waits } = newSpacedQueue();
    await queue.run('a', send, spaced('one'));

    const cancelledAfterTheWait = { ...spaced('one'), cancelled: () => waits.length > 0 };
    await expect(queue.run('b', send, cancelledAfterTheWait)).rejects.toBeInstanceOf(RequestCancelled);

    expect(started).toEqual([0]);
  });

  it('queue refuses a request under a cooldown without waiting for the turn of its owner', async () => {
    const { queue, send, waits } = newSpacedQueue();
    await expect(
      queue.run('a', () => Promise.reject(new ClientError('throttled', '429')), spaced('one')),
    ).rejects.toThrow();

    await expectClientError(queue.run('b', send, spaced('one')));

    expect(waits).toEqual([]);
  });
});
