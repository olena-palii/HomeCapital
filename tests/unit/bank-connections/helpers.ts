import { createServices } from '@services';
import type { BankAccountMapping, BankProvider, SecretStore, Services } from '@services';
import { memoryDb } from '@db';
import type {
  BankClient,
  BankSession,
  FetchedBankAccount,
  FetchedBankOperation,
  FetchedOperations,
} from '@services/clients/banks/client';
import { FakeRatesClient } from '../rates/helpers';
import { unwrap } from '../helpers';

export const NOW = new Date('2026-12-21T12:00:00Z');
export const IBAN = 'UA213223130000026007233566001';
export const WINDOW = 2_682_000;

export const secondsOf = (instant: string) => Date.parse(instant) / 1000;

export const bankAccount = (over: Partial<FetchedBankAccount> = {}): FetchedBankAccount => ({
  id: 'uah',
  kind: 'account',
  label: 'black UAH •• 1234',
  currency: 'UAH',
  iban: IBAN,
  masked_pans: ['537541******1234'],
  ...over,
});

export const wiseAccount = (over: Partial<FetchedBankAccount> = {}): FetchedBankAccount => ({
  id: '1001',
  kind: 'multi',
  label: 'Personal',
  currency: null,
  iban: null,
  masked_pans: [],
  ...over,
});

export const operation = (over: Partial<FetchedBankOperation> = {}): FetchedBankOperation => ({
  id: 'op-1',
  time: secondsOf('2026-12-10T22:30:00Z'),
  amount: -100,
  currency: null,
  description: 'Silpo',
  pending: false,
  status: null,
  direction: null,
  type: null,
  comment: null,
  mcc: 5411,
  purchase: null,
  commission: null,
  balance_after: null,
  counterparty: null,
  counterparty_account: null,
  ...over,
});

type Read = { owner: string; token: string; accountId: string; from: number; to: number };

export class FakeBankClient implements BankClient {
  readonly maxWindowSeconds = WINDOW;
  clientName = 'Olena P.';
  accounts: FetchedBankAccount[] = [bankAccount()];
  clientCalls: BankSession[] = [];
  reads: Read[] = [];
  clientError: (session: BankSession) => Error | undefined = () => undefined;
  operationsOf: (read: Read) => FetchedBankOperation[] | Promise<FetchedBankOperation[]> = () => [];
  unreadOf: (read: Read) => number = () => 0;

  client(session: BankSession) {
    this.clientCalls.push(session);
    const error = this.clientError(session);
    if (error) return Promise.reject(error);
    return Promise.resolve({ name: this.clientName, accounts: this.accounts });
  }

  async operations({ owner, token }: BankSession, accountId: string, from: number, to: number) {
    const read = { owner, token, accountId, from, to };
    this.reads.push(read);
    const operations = await this.operationsOf(read);
    const answer: FetchedOperations = {
      operations: operations.filter((given) => given.time >= from && given.time <= to),
      unread: this.unreadOf(read),
    };
    return answer;
  }
}

export class MemorySecrets implements SecretStore {
  readonly entries = new Map<string, string>();
  blocked: 'demo' | 'no-encryption' | null = null;

  unavailable() {
    return this.blocked;
  }

  has(key: string) {
    return this.entries.has(key);
  }

  read(key: string) {
    return this.entries.get(key) ?? null;
  }

  write(key: string, secret: string) {
    this.entries.set(key, secret);
  }

  remove(key: string) {
    this.entries.delete(key);
  }
}

export function setup() {
  const bank = new FakeBankClient();
  const wise = new FakeBankClient();
  wise.accounts = [wiseAccount()];
  const secrets = new MemorySecrets();
  const clock = { now: NOW };
  const db = memoryDb();
  const services = createServices(
    db,
    new FakeRatesClient(() => undefined),
    () => clock.now,
    undefined,
    undefined,
    undefined,
    undefined,
    { clients: { monobank: bank, wise }, secrets },
  );
  return { db, services, bank, wise, secrets, clock };
}

export async function idle(services: Services): Promise<void> {
  while (services.bankConnections.state().connections.some((connection) => connection.syncing))
    await new Promise((resolve) => setImmediate(resolve));
}

export function addBank(services: Services, name = 'Monobank') {
  return unwrap(services.institutions.create({ name, kind: 'bank' }));
}

export function addAccount(services: Services, input: Record<string, unknown>) {
  return unwrap(services.accounts.create({ name: 'Black', currency: 'UAH', ...input }));
}

export async function draftOf(services: Services, token = 'token-1', provider: BankProvider = 'monobank') {
  return unwrap(await services.bankConnections.check(provider, token));
}

export const mapping = (over: Partial<BankAccountMapping> = {}): BankAccountMapping => ({
  provider_account_id: 'uah',
  account_id: 'new',
  sync_from: '2026-12-01',
  ...over,
});

export async function connect(
  services: Services,
  mappings: BankAccountMapping[] = [mapping()],
  provider: BankProvider = 'monobank',
) {
  const { draft } = await draftOf(services, 'token-1', provider);
  const connection = unwrap(services.bankConnections.connect(draft, { institution_id: null, accounts: mappings }));
  await idle(services);
  return connection;
}

export const connectionOf = (services: Services) => services.bankConnections.state().connections[0];

export async function syncAgain(services: Services) {
  unwrap(services.bankConnections.sync(connectionOf(services).id));
  await idle(services);
}

export const transactionsOf = (services: Services) => services.transactions.list({ size: 1000 }).items;
