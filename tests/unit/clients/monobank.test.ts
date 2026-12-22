import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MonobankClient } from '@services/clients/banks/monobank';
import * as http from '@services/clients/http';
import { BankAnswerIncomplete } from '@services/clients/banks/client';
import { RequestCancelled, resetQueues } from '@services/clients/queue';

const SESSION = { owner: 'key-1', token: 'token-1' };

const account = (over: Record<string, unknown> = {}) => ({
  id: 'acc-uah',
  balance: 100_00,
  creditLimit: 0,
  type: 'black',
  currencyCode: 980,
  cashbackType: 'UAH',
  maskedPan: ['537541******1234'],
  iban: 'UA213223130000026007233566001',
  ...over,
});

const item = (over: Record<string, unknown> = {}) => ({
  id: 'op-1',
  time: 1_700_000_000,
  description: 'Silpo',
  mcc: 5411,
  originalMcc: 5411,
  hold: false,
  amount: -12345,
  operationAmount: -12345,
  currencyCode: 980,
  commissionRate: 0,
  cashbackAmount: 0,
  balance: 500000,
  ...over,
});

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

const info = (accounts: unknown[], jars?: unknown[]) => ({ clientId: 'c', name: 'Olena P.', accounts, jars });

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resetQueues();
});

describe('MonobankClient.client', () => {
  it('MonobankClient answers the name and the accounts of the token with currency, IBAN, and masked cards', async () => {
    stubFetch(info([account()]));
    await expect(new MonobankClient().client(SESSION)).resolves.toEqual({
      name: 'Olena P.',
      accounts: [
        {
          id: 'acc-uah',
          kind: 'account',
          label: 'black UAH •• 1234',
          currency: 'UAH',
          iban: 'UA213223130000026007233566001',
          masked_pans: ['537541******1234'],
        },
      ],
    });
  });

  it('MonobankClient answers a jar as an account of the kind jar with its title as the label', async () => {
    stubFetch(info([], [{ id: 'jar-1', title: 'Car', description: '', currencyCode: 840, balance: 1, goal: 2 }]));
    const { accounts } = await new MonobankClient().client(SESSION);
    expect(accounts).toEqual([
      { id: 'jar-1', kind: 'jar', label: 'Car', currency: 'USD', iban: null, masked_pans: [] },
    ]);
  });

  it('MonobankClient gives no currency to an account in a currency it does not know', async () => {
    stubFetch(info([account({ currencyCode: 999, maskedPan: [] })]));
    const { accounts } = await new MonobankClient().client(SESSION);
    expect(accounts[0]).toMatchObject({ currency: null, label: 'black' });
  });
});

describe('MonobankClient.operations', () => {
  const FROM = 1_699_000_000;
  const TO = 1_701_000_000;
  const operations = () => afterTheWaits(new MonobankClient().operations(SESSION, 'acc-uah', FROM, TO));

  it('MonobankClient answers amounts in units of the currency, oldest first', async () => {
    stubFetch([
      item({ id: 'late', time: 1_700_000_200, amount: -12345, balance: 500000, commissionRate: 150 }),
      item({ id: 'early', time: 1_700_000_100, amount: 100000, hold: true, comment: '', counterName: 'Ivan' }),
    ]);
    const answer = await operations();
    const result = answer.operations;
    expect(answer.unread).toBe(0);
    expect(result.map((o) => o.id)).toEqual(['early', 'late']);
    expect(result[0]).toEqual({
      id: 'early',
      time: 1_700_000_100,
      amount: 1000,
      currency: null,
      description: 'Silpo',
      pending: true,
      status: null,
      direction: null,
      type: null,
      comment: null,
      mcc: 5411,
      purchase: null,
      commission: null,
      balance_after: 5000,
      counterparty: 'Ivan',
      counterparty_account: null,
    });
    expect(result[1]).toMatchObject({ amount: -123.45, commission: 1.5, pending: false });
  });

  it('MonobankClient answers a purchase in another currency with its amount and currency, and none in the currency of the account', async () => {
    stubFetch(info([account()]), [
      item({ id: 'abroad', time: 1_700_000_100, operationAmount: -1000, currencyCode: 392 }),
      item({ id: 'home', time: 1_700_000_200 }),
      item({ id: 'unknown', time: 1_700_000_300, currencyCode: 999 }),
    ]);
    const client = new MonobankClient();
    await client.client(SESSION);
    const { operations: result } = await afterTheWaits(client.operations(SESSION, 'acc-uah', FROM, TO));
    expect(result.map((o) => o.purchase)).toEqual([{ amount: -1000, currency: 'JPY' }, null, null]);
  });

  it('MonobankClient follows a page of 500 operations with a request that ends at the oldest one, and answers each once', async () => {
    const full = Array.from({ length: 500 }, (_, i) => item({ id: `op-${i}`, time: 1_700_000_500 - i }));
    const fetchMock = stubFetch(full, [full[499], item({ id: 'older', time: 1_700_000_000 })]);
    const { operations: result } = await operations();
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      `https://api.monobank.ua/personal/statement/acc-uah/${FROM}/${TO}`,
      `https://api.monobank.ua/personal/statement/acc-uah/${FROM}/1700000001`,
    ]);
    expect(result).toHaveLength(501);
    expect(result[0].id).toBe('older');
  });

  it('MonobankClient asks for no further page once its session is cancelled', async () => {
    const full = Array.from({ length: 500 }, (_, i) => item({ id: `op-${i}`, time: 1_700_000_500 - i }));
    const fetchMock = stubFetch(full);
    const session = { ...SESSION, cancelled: () => fetchMock.mock.calls.length > 0 };

    const failure = await afterTheWaits(new MonobankClient().operations(session, 'acc-uah', FROM, TO)).catch(
      (e: unknown) => e,
    );

    expect(failure).toBeInstanceOf(RequestCancelled);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('MonobankClient fails as an incomplete answer on 500 operations of one second', async () => {
    const full = Array.from({ length: 500 }, (_, i) => item({ id: `op-${i}` }));
    stubFetch(full);
    await expect(operations()).rejects.toBeInstanceOf(BankAnswerIncomplete);
  });

  it('MonobankClient sends the token in X-Token, the owner, the interval of 61 seconds, no retry, and refuses a redirect', async () => {
    const queued = vi.spyOn(http, 'queueRequest');
    const fetchMock = stubFetch(info([account()]));
    await new MonobankClient().client(SESSION);
    expect(queued).toHaveBeenCalledWith(
      'https://api.monobank.ua/personal/client-info',
      { method: 'GET', headers: { 'X-Token': 'token-1' }, redirect: 'error' },
      expect.objectContaining({ retries: 0, owner: 'key-1', minIntervalMs: 61_000 }),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.monobank.ua/personal/client-info',
      expect.objectContaining({ headers: { 'X-Token': 'token-1' }, redirect: 'error' }),
    );
  });
});
