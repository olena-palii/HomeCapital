import { describe, it, expect } from 'vitest';
import { problemOf } from '@services/bank-sync';
import { ClientError } from '@services/clients/errors';
import { BankAnswerIncomplete } from '@services/clients/banks/client';

const NOW = Date.parse('2026-12-21T12:00:00Z') / 1000;
const problem = (error: unknown) => problemOf(error, NOW, null);
const without = (kind: string) => ({ kind, retry_at: null });

describe('problemOf', () => {
  it('problemOf names the problem of each kind of failure, with the time to wait of a throttled one', () => {
    expect(problem(new ClientError('client', 'm', undefined, 401))).toEqual(without('token-refused'));
    expect(problem(new ClientError('client', 'm', undefined, 403))).toEqual(without('token-refused'));
    expect(problem(new ClientError('throttled', 'm', 60_000))).toEqual({
      kind: 'throttled',
      retry_at: '2026-12-21T12:01:00.000Z',
    });
    expect(problem(new ClientError('throttled', 'm'))).toEqual({
      kind: 'throttled',
      retry_at: '2026-12-21T12:15:00.000Z',
    });
    expect(problem(new ClientError('offline', 'm'))).toEqual(without('offline'));
    expect(problem(new ClientError('unreachable', 'm'))).toEqual(without('unreachable'));
    expect(problem(new ClientError('server', 'm', undefined, 503))).toEqual(without('bank-error'));
    expect(problem(new ClientError('client', 'm', undefined, 400))).toEqual(without('unexpected-answer'));
    expect(problem(new BankAnswerIncomplete())).toEqual(without('incomplete'));
  });

  it('problemOf keeps the stored problem during a cooldown, and names it unreachable without one', () => {
    const stored = { kind: 'throttled' as const, retry_at: '2026-12-21T12:01:00.000Z' };
    expect(problemOf(new ClientError('cooldown', 'm'), NOW, stored)).toEqual(stored);
    expect(problem(new ClientError('cooldown', 'm'))).toEqual(without('unreachable'));
  });

  it('problemOf throws on any other error', () => {
    const bug = new Error('bug');
    expect(() => problem(bug)).toThrow(bug);
  });
});
