import { describe, it, expect, vi } from 'vitest';
import {
  WINDOW,
  type FakeBankClient,
  bankAccount,
  connect,
  connectionOf,
  draftOf,
  idle,
  mapping,
  operation,
  secondsOf,
  setup,
  syncAgain,
  transactionsOf,
  addAccount,
  addBank,
  NOW,
} from './helpers';
import { unwrap } from '../helpers';

const DAY_MS = 86_400_000;
const END_OF_DEC_20_KYIV = secondsOf('2026-12-20T22:00:00Z') - 1;
const END_OF_DEC_21_KYIV = secondsOf('2026-12-21T22:00:00Z') - 1;

function heldRead(bank: FakeBankClient) {
  const before = bank.reads.length;
  let answer = () => {};
  bank.operationsOf = () => new Promise((resolve) => (answer = () => resolve([])));
  return {
    answer: () => {
      bank.operationsOf = () => [];
      answer();
    },
    asked: async () => {
      while (bank.reads.length === before) await new Promise((resolve) => setImmediate(resolve));
      await new Promise((resolve) => setImmediate(resolve));
    },
  };
}

describe('BankConnectionService sync', () => {
  it('a sync imports the operations of a mapped account as transactions of its account, with the status, the id, and the Kyiv date', async () => {
    const { services, bank } = setup();
    bank.operationsOf = () => [operation({ pending: true })];

    await connect(services);

    const account = services.accounts.choices().find((a) => a.name === 'black UAH •• 1234');
    expect(transactionsOf(services)).toMatchObject([
      {
        account_id: account?.id,
        date: '2026-12-11',
        original_amount: -100,
        original_currency: 'UAH',
        bank_transaction_id: 'op-1',
        bank_status: 'pending',
        origin: 'imported',
      },
    ]);
  });

  it('an account set to Do not sync is not asked for', async () => {
    const { services, bank } = setup();
    bank.accounts = [bankAccount(), bankAccount({ id: 'jar', kind: 'jar', iban: null })];

    await connect(services, [mapping(), mapping({ provider_account_id: 'jar', account_id: null })]);

    expect([...new Set(bank.reads.map((read) => read.accountId))]).toEqual(['uah']);
  });

  it('a first sync reads from Import from to the end of yesterday in windows of 31 days and 1 hour, oldest first', async () => {
    const { services, bank } = setup();

    await connect(services, [mapping({ sync_from: '2026-10-01' })]);

    const start = secondsOf('2026-09-30T21:00:00Z');
    expect(bank.reads.map((read) => [read.from, read.to])).toEqual([
      [start, start + WINDOW],
      [start + WINDOW, start + 2 * WINDOW],
      [start + 2 * WINDOW, END_OF_DEC_20_KYIV],
    ]);
  });

  it('a sync on a day whose yesterday a sync statement covers reads no operations', async () => {
    const { services, bank, clock } = setup();
    await connect(services);
    bank.reads = [];
    clock.now = new Date(NOW.getTime() + 3_600_000);

    await syncAgain(services);

    expect(bank.reads).toEqual([]);
    expect(services.statementImports.list({}).items).toHaveLength(1);
  });

  it('a sync on a later day reads to the end of yesterday, from 7 days before the last day a sync statement covers', async () => {
    const { services, bank, clock } = setup();
    await connect(services);
    bank.reads = [];
    clock.now = new Date(NOW.getTime() + DAY_MS);

    await syncAgain(services);

    expect(bank.reads.map((read) => [read.from, read.to])).toEqual([
      [secondsOf('2026-12-12T22:00:00Z'), END_OF_DEC_21_KYIV],
    ]);
  });

  it('a second sync reads from Import from when 7 days before the end of the first are earlier', async () => {
    const { services, bank, clock } = setup();
    await connect(services, [mapping({ sync_from: '2026-12-20' })]);
    bank.reads = [];
    clock.now = new Date(NOW.getTime() + DAY_MS);

    await syncAgain(services);

    expect(bank.reads.map((read) => [read.from, read.to])).toEqual([
      [secondsOf('2026-12-19T22:00:00Z'), END_OF_DEC_21_KYIV],
    ]);
  });

  it('an Import from changed during a sync is read from by the next sync', async () => {
    const { services, bank, clock } = setup();
    await connect(services);
    clock.now = new Date(NOW.getTime() + DAY_MS);
    const { id } = connectionOf(services);
    const account = services.accounts.choices().find((a) => a.name === 'black UAH •• 1234');
    const held = heldRead(bank);
    unwrap(services.bankConnections.sync(id));
    await held.asked();

    unwrap(
      services.bankConnections.updateAccounts(id, [mapping({ account_id: account?.id, sync_from: '2026-11-20' })]),
    );
    held.answer();
    await idle(services);
    bank.reads = [];
    await syncAgain(services);

    expect(bank.reads[0].from).toBe(secondsOf('2026-11-19T22:00:00Z'));
  });

  it('a disconnect during a sync cancels the session the bank client was given', async () => {
    const { services, bank, clock } = setup();
    await connect(services);
    clock.now = new Date(NOW.getTime() + DAY_MS);
    const { id } = connectionOf(services);
    const held = heldRead(bank);
    unwrap(services.bankConnections.sync(id));
    await held.asked();
    const session = bank.clientCalls[bank.clientCalls.length - 1];

    expect(session.cancelled?.()).toBe(false);
    unwrap(services.bankConnections.disconnect(id));

    expect(session.cancelled?.()).toBe(true);
    held.answer();
  });

  it('state does not decrypt the token', async () => {
    const { services, secrets } = setup();
    await connect(services);
    const read = vi.spyOn(secrets, 'read');

    services.bankConnections.state();

    expect(read).not.toHaveBeenCalled();
  });

  it('an operation read again is not stored twice, and a pending one that became booked is updated', async () => {
    const { services, bank, clock } = setup();
    const time = secondsOf('2026-12-18T10:00:00Z');
    bank.operationsOf = () => [operation({ pending: true, time })];
    await connect(services);
    clock.now = new Date(NOW.getTime() + DAY_MS);
    bank.operationsOf = () => [operation({ pending: false, time })];

    await syncAgain(services);

    expect(transactionsOf(services)).toMatchObject([{ bank_transaction_id: 'op-1', bank_status: 'booked' }]);
    expect(connectionOf(services).last_sync_written).toBe(1);
  });

  it('a sync that read operations records a statement named Monobank sync with the period of its window', async () => {
    const { services, bank } = setup();
    bank.operationsOf = () => [operation()];

    await connect(services);

    const listed = services.statementImports.list({}).items;
    expect(listed).toHaveLength(1);
    expect(listed[0]).toMatchObject({ file_name: 'Monobank sync' });
    expect(JSON.stringify(listed[0])).toContain('2026-12-01');
    expect(JSON.stringify(listed[0])).toContain('2026-12-20');
  });

  it('a window without operations records a statement without transactions, and the next sync goes on after it', async () => {
    const { services, bank, clock } = setup();
    await connect(services);
    expect(services.statementImports.list({}).items).toMatchObject([
      { file_name: 'Monobank sync', period_from: '2026-12-01', period_to: '2026-12-20', created: 0, origin: 'fetched' },
    ]);
    bank.reads = [];
    clock.now = new Date(NOW.getTime() + DAY_MS);

    await syncAgain(services);

    expect(bank.reads[0].from).toBe(secondsOf('2026-12-12T22:00:00Z'));
  });

  it('a deleted sync statement whose days no other sync statement covers has them read again by the next sync', async () => {
    const { services, bank } = setup();
    await connect(services, [mapping({ sync_from: '2026-10-01' })]);
    const [oldest] = services.statementImports.list({ sortBy: 'period_from', sortOrder: 'asc' }).items;
    unwrap(services.statementImports.batchDelete([oldest.id]));
    bank.reads = [];

    await syncAgain(services);

    expect(bank.reads[0].from).toBe(secondsOf('2026-09-30T21:00:00Z'));
  });

  it('a sync that ends well sets the time of the last sync and how many transactions it wrote, and clears the problem', async () => {
    const { services, bank } = setup();
    bank.operationsOf = () => [operation(), operation({ id: 'op-2', description: 'ATB' })];

    await connect(services);

    expect(connectionOf(services)).toMatchObject({
      last_sync_at: NOW.toISOString(),
      last_sync_written: 2,
      problem: null,
      syncing: null,
    });
  });

  it('a bank account the token got since the last sync is added unmapped', async () => {
    const { services, bank } = setup();
    await connect(services);
    bank.accounts = [bankAccount(), bankAccount({ id: 'new-card', label: 'white UAH •• 9999', iban: null })];

    await syncAgain(services);

    expect(connectionOf(services)).toMatchObject({ accounts_synced: 1, accounts_total: 2 });
    expect(services.bankConnections.accounts(connectionOf(services).id)[1]).toMatchObject({
      provider_account_id: 'new-card',
      account_id: null,
    });
  });

  it('sync answers at once with the state syncing, and a second sync meanwhile starts no second read', async () => {
    const { services, bank, clock } = setup();
    await connect(services);
    clock.now = new Date(NOW.getTime() + DAY_MS);
    bank.clientCalls = [];
    const { id } = connectionOf(services);

    const first = unwrap(services.bankConnections.sync(id));
    const second = unwrap(services.bankConnections.sync(id));

    expect(first.syncing).toMatchObject({ account: 'black UAH •• 1234', to: '2026-12-21' });
    expect(second.syncing).not.toBeNull();
    await idle(services);
    expect(bank.clientCalls).toHaveLength(1);
  });

  it('onChanged is told when a sync starts, after each window, and when it ends; onWritten only when a transaction was written', async () => {
    const { services, bank, clock } = setup();
    await connect(services, [mapping({ sync_from: '2026-11-01' })]);
    let changed = 0;
    let written = 0;
    services.bankConnections.onChanged(() => changed++);
    services.bankConnections.onWritten(() => written++);

    clock.now = new Date(NOW.getTime() + DAY_MS);
    await syncAgain(services);
    expect([changed, written]).toEqual([3, 0]);

    clock.now = new Date(NOW.getTime() + 2 * DAY_MS);
    bank.operationsOf = () => [operation({ time: secondsOf('2026-12-18T10:00:00Z') })];
    await syncAgain(services);
    expect([changed, written]).toEqual([6, 1]);
  });

  it('a draft is replaced by the next check', async () => {
    const { services } = setup();
    const first = await draftOf(services);
    await draftOf(services);

    expect(services.bankConnections.connect(first.draft, { institution_id: null, accounts: [] })).toMatchObject({
      ok: false,
    });
  });

  describe('Wise', () => {
    const multi = (services: ReturnType<typeof setup>['services']) => {
      const wiseBank = addBank(services, 'Wise');
      return addAccount(services, { institution_id: wiseBank.id, name: 'Personal', currency: null });
    };
    const USD = (id: string, amount: number, over = {}) =>
      operation({ id, amount, currency: 'USD', time: secondsOf('2026-12-10T10:00:00Z'), ...over });

    it('a multi bank account is connected to an account without a currency, and a sync writes its operations in their own currencies to it', async () => {
      const { services, wise } = setup();
      const personal = multi(services);
      wise.operationsOf = () => [
        USD('A', -5),
        operation({ id: 'B', amount: -300, currency: 'CZK', time: secondsOf('2026-12-11T10:00:00Z') }),
      ];

      await connect(services, [mapping({ provider_account_id: '1001', account_id: personal.id })], 'wise');

      expect(
        transactionsOf(services).map((t) => [
          t.account_id,
          t.bank_transaction_id,
          t.original_currency,
          t.original_amount,
        ]),
      ).toEqual([
        [personal.id, 'B', 'CZK', -300],
        [personal.id, 'A', 'USD', -5],
      ]);
    });

    it('a conversion is stored as two transactions of one id in two currencies, and a second sync stores neither again', async () => {
      const { services, wise, clock } = setup();
      const personal = multi(services);
      const time = secondsOf('2026-12-18T10:00:00Z');
      wise.operationsOf = () => [
        operation({ id: 'BAL-1', amount: -670.26, currency: 'USD', direction: 'NEUTRAL', time }),
        operation({ id: 'BAL-1', amount: 14590.01, currency: 'CZK', direction: 'NEUTRAL', time }),
      ];
      await connect(services, [mapping({ provider_account_id: '1001', account_id: personal.id })], 'wise');
      expect(
        transactionsOf(services).map((t) => [t.original_currency, t.original_amount, t.bank_direction]),
      ).toHaveLength(2);
      clock.now = new Date(NOW.getTime() + DAY_MS);

      await syncAgain(services);

      expect(
        transactionsOf(services)
          .map((t) => [t.bank_transaction_id, t.original_currency])
          .sort(),
      ).toEqual([
        ['BAL-1', 'CZK'],
        ['BAL-1', 'USD'],
      ]);
      expect(connectionOf(services).last_sync_written).toBe(0);
    });

    it('the state of a connection has the operations its last sync could not read, summed over its windows, and 0 after a sync that read all', async () => {
      const { services, wise, clock } = setup();
      const personal = multi(services);
      wise.unreadOf = () => 2;

      await connect(
        services,
        [mapping({ provider_account_id: '1001', account_id: personal.id, sync_from: '2026-10-01' })],
        'wise',
      );
      expect(connectionOf(services).unread).toBe(6);

      wise.unreadOf = () => 0;
      clock.now = new Date(NOW.getTime() + DAY_MS);
      await syncAgain(services);
      expect(connectionOf(services).unread).toBe(0);
    });

    it('a Wise connection reads to the end of yesterday in UTC and records its statements as Wise sync', async () => {
      const { services, wise } = setup();
      const personal = multi(services);
      wise.operationsOf = () => [USD('A', -5)];

      await connect(
        services,
        [mapping({ provider_account_id: '1001', account_id: personal.id, sync_from: '2026-12-01' })],
        'wise',
      );

      expect(wise.reads.map((read) => [read.from, read.to])).toEqual([
        [secondsOf('2026-12-01T00:00:00Z'), secondsOf('2026-12-21T00:00:00Z') - 1],
      ]);
      expect(services.statementImports.list({}).items).toMatchObject([
        { file_name: 'Wise sync', period_from: '2026-12-01', period_to: '2026-12-20', origin: 'fetched' },
      ]);
    });
  });
});
