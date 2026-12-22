import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { WiseClient } from '@services/clients/banks/wise';
import * as http from '@services/clients/http';
import { RequestCancelled, resetQueues } from '@services/clients/queue';

const SESSION = { owner: 'key-1', token: 'token-1' };

const profile = (over: Record<string, unknown> = {}) => ({
  id: 1001,
  type: 'PERSONAL',
  fullName: 'Olena Test',
  currentState: 'VISIBLE',
  ...over,
});

const activity = (over: Record<string, unknown> = {}) => ({
  id: 'act-1',
  type: 'CARD_PAYMENT',
  resource: { type: 'CARD_TRANSACTION', id: '4744825945' },
  title: '<strong>Alza</strong>',
  description: '',
  primaryAmount: '218 CZK',
  secondaryAmount: '',
  status: 'COMPLETED',
  createdOn: '2026-03-05T15:11:48.000Z',
  updatedOn: '2026-03-05T15:11:48.000Z',
  ...over,
});

const page = (activities: unknown[], cursor: string | null = null) => ({ cursor, activities });

function stubFetch(...bodies: unknown[]) {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    void url;
    void init;
    const body = bodies.length > 1 ? bodies.shift() : bodies[0];
    return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

async function afterTheWaits<T>(request: Promise<T>): Promise<T> {
  const settled = request.catch((e: unknown) => e);
  await vi.runAllTimersAsync();
  await settled;
  return request;
}

const FROM = Date.parse('2026-03-01T00:00:00Z') / 1000;
const TO = Date.parse('2026-03-31T23:59:59Z') / 1000;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resetQueues();
});

describe('WiseClient.client', () => {
  it('WiseClient answers the name of the first visible personal profile and one multi account without a currency for each visible profile', async () => {
    stubFetch([
      profile({ id: 1, type: 'BUSINESS', fullName: 'Shop Ltd' }),
      profile({ id: 2, fullName: 'Olena Test' }),
      profile({ id: 3, fullName: 'Old Olena', currentState: 'HIDDEN' }),
      profile({ id: 4, fullName: 'Gone', currentState: 'DEACTIVATED' }),
    ]);
    await expect(afterTheWaits(new WiseClient().client(SESSION))).resolves.toEqual({
      name: 'Olena Test',
      accounts: [
        { id: '1', kind: 'multi', label: 'Shop Ltd', currency: null, iban: null, masked_pans: [] },
        { id: '2', kind: 'multi', label: 'Personal', currency: null, iban: null, masked_pans: [] },
      ],
    });
  });

  it('WiseClient names the client after the first visible profile when none is personal', async () => {
    stubFetch([profile({ id: 1, type: 'BUSINESS', fullName: 'Shop Ltd' })]);
    const answer = await afterTheWaits(new WiseClient().client(SESSION));
    expect(answer.name).toBe('Shop Ltd');
  });
});

describe('WiseClient.operations', () => {
  const operations = () => afterTheWaits(new WiseClient().operations(SESSION, '2', FROM, TO));

  it('WiseClient reads the activities of the profile between the two times and answers its operations oldest first with the count of unread', async () => {
    const fetchMock = stubFetch(
      page([
        activity({
          id: 'late',
          resource: { type: 'CARD_TRANSACTION', id: '2' },
          createdOn: '2026-03-20T10:00:00.000Z',
        }),
        activity({
          id: 'early',
          resource: { type: 'CARD_TRANSACTION', id: '1' },
          createdOn: '2026-03-10T10:00:00.000Z',
        }),
        activity({ id: 'odd', type: 'DIRECT_DEBIT', createdOn: '2026-03-12T10:00:00.000Z' }),
        activity({ id: 'cancelled', status: 'CANCELLED', createdOn: '2026-03-13T10:00:00.000Z' }),
      ]),
    );
    const answer = await operations();
    expect(answer.operations.map((o) => o.id)).toEqual(['CARD_TRANSACTION-1', 'CARD_TRANSACTION-2']);
    expect(answer.unread).toBe(1);
    const url = new URL(fetchMock.mock.calls[0][0]);
    expect(url.origin + url.pathname).toBe('https://api.wise.com/2026Q4/profiles/2/activities');
    expect(url.searchParams.get('size')).toBe('100');
    expect(url.searchParams.get('since')).toBe('2026-03-01T00:00:00.000Z');
    expect(url.searchParams.get('until')).toBe('2026-03-31T23:59:59.999Z');
    expect(url.searchParams.has('nextCursor')).toBe(false);
  });

  it('WiseClient follows a page with a cursor with the next one and answers an activity of two pages once', async () => {
    const twice = activity({ id: 'same', resource: { type: 'CARD_TRANSACTION', id: '7' } });
    const fetchMock = stubFetch(
      page([twice, activity({ id: 'a', resource: { type: 'CARD_TRANSACTION', id: '8' } })], 'next-1'),
      page([twice], null),
    );
    const answer = await operations();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(new URL(fetchMock.mock.calls[1][0]).searchParams.get('nextCursor')).toBe('next-1');
    expect(answer.operations.map((o) => o.id)).toEqual(['CARD_TRANSACTION-7', 'CARD_TRANSACTION-8']);
  });

  it('WiseClient leaves out an activity created outside the window', async () => {
    stubFetch(
      page([
        activity({ id: 'before', createdOn: '2026-02-28T23:59:59.000Z' }),
        activity({ id: 'inside', resource: { type: 'CARD_TRANSACTION', id: '9' } }),
        activity({ id: 'after', createdOn: '2026-04-01T00:00:00.000Z' }),
      ]),
    );
    const answer = await operations();
    expect(answer.operations.map((o) => o.id)).toEqual(['CARD_TRANSACTION-9']);
  });

  it('WiseClient answers an activity created within the last second of the window', async () => {
    const fetchMock = stubFetch(page([activity({ id: 'last', createdOn: '2026-03-31T23:59:59.731Z' })]));
    const answer = await afterTheWaits(
      new WiseClient().operations(
        SESSION,
        '1',
        Date.parse('2026-03-01T00:00:00Z') / 1000,
        Date.parse('2026-03-31T23:59:59Z') / 1000,
      ),
    );
    expect(answer.operations).toHaveLength(1);
    expect(new URL(fetchMock.mock.calls[0][0]).searchParams.get('until')).toBe('2026-03-31T23:59:59.999Z');
  });

  it('WiseClient sends the token in Authorization, the owner, the interval of a second, no retry, and refuses a redirect', async () => {
    const queued = vi.spyOn(http, 'queueRequest');
    const fetchMock = stubFetch([profile()]);
    await afterTheWaits(new WiseClient().client(SESSION));
    expect(queued).toHaveBeenCalledWith(
      'https://api.wise.com/v2/profiles',
      { method: 'GET', headers: { Authorization: 'Bearer token-1' }, redirect: 'error' },
      expect.objectContaining({ retries: 0, owner: 'key-1', minIntervalMs: 1000 }),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.wise.com/v2/profiles',
      expect.objectContaining({ headers: { Authorization: 'Bearer token-1' }, redirect: 'error' }),
    );
  });

  it('WiseClient asks for no further page once its session is cancelled', async () => {
    const fetchMock = stubFetch(page([activity()], 'next-1'));
    const session = { ...SESSION, cancelled: () => fetchMock.mock.calls.length > 0 };

    const failure = await afterTheWaits(new WiseClient().operations(session, '2', FROM, TO)).catch((e: unknown) => e);

    expect(failure).toBeInstanceOf(RequestCancelled);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
