import { createHash, randomUUID } from 'node:crypto';
import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import { bankProviders } from '@db';
import type { BankProvider, ReadRepository, Repository, bankConnectionAccounts, bankConnections } from '@db';
import type { Origin, statements, transactions } from '@db';
import { log } from '@logger';
import { problemOf, statementStepOf, syncWindows } from './bank-sync';
import type { BankProblem, SyncWindow } from './bank-sync';
import type { BankClient, BankSession, FetchedBankAccount, FetchedBankOperation } from './clients/banks/client';
import {
  DEFAULT_DATE_FORMAT,
  DEFAULT_NUMBER_FORMAT,
  addDays,
  errorNotFound,
  fromUtc,
  inTransaction,
  toUtc,
} from './core';
import type { Issue, Result, Transact } from './core';
import type { AccountChoice, AccountService } from './accounts';
import type { CardService } from './cards';
import type { InstitutionService } from './institutions';
import type { StatementService } from './statements';
import type { TransactionService } from './transactions';

export { bankProviders };
export type { BankProvider };
export type { BankProblem };
export type { BankProblemKind } from '@db';

export interface SecretStore {
  unavailable(): 'demo' | 'no-encryption' | null;
  has(key: string): boolean;
  read(key: string): string | null;
  write(key: string, secret: string): void;
  remove(key: string): void;
}

export type Banks = { clients: Partial<Record<BankProvider, BankClient>>; secrets: SecretStore };

type IsoDate = string;
type IsoTimestamp = string;

export type BankConnectionState = {
  id: number;
  provider: BankProvider;
  institution_id: number;
  institution_name: string;
  client_name: string;
  accounts_synced: number;
  accounts_total: number;
  syncing: { account: string; from: IsoDate; to: IsoDate } | null;
  last_sync_at: IsoTimestamp | null;
  last_sync_written: number | null;
  unread: number;
  problem: BankProblem | null;
};

export type BankConnectionsState = {
  unavailable: 'demo' | 'no-encryption' | null;
  connections: BankConnectionState[];
};

export type BankAccountOffer = {
  provider_account_id: string;
  kind: 'account' | 'jar' | 'multi';
  label: string;
  currency: string | null;
  iban: string | null;
  last_fours: string[];
  suggested_account_id: number | null;
  suggested_from: IsoDate;
};

export type BankDraft = { draft: string; client_name: string; accounts: BankAccountOffer[] };

export type BankAccountMapping = {
  provider_account_id: string;
  account_id: number | 'new' | null;
  sync_from: IsoDate;
};

export type BankConnectChoice = { institution_id: number | null; accounts: BankAccountMapping[] };

export type BankAccountLink = BankAccountOffer & { account_id: number | null; sync_from: IsoDate | null };

export type BankIssue = Issue & { problem?: BankProblem };

export type BankConnectionDto = InferSelectModel<typeof bankConnections>;
export type BankConnectionInsert = InferInsertModel<typeof bankConnections>;
export type BankAccountDto = InferSelectModel<typeof bankConnectionAccounts>;
export type BankAccountInsert = InferInsertModel<typeof bankConnectionAccounts>;

const PROVIDERS: Record<BankProvider, { title: string; timeZone: string }> = {
  monobank: { title: 'Monobank', timeZone: 'Europe/Kyiv' },
  wise: { title: 'Wise', timeZone: 'UTC' },
};

const DRAFT_LIFETIME_SECONDS = 10 * 60;
const DAY_SECONDS = 24 * 60 * 60;
const OVERLAP_SECONDS = 7 * DAY_SECONDS;
const FIRST_SYNC_SECONDS = 31 * DAY_SECONDS;
const MOST_ACCOUNT_NAME_LENGTH = 20;

export const errorDraftGone = 'Check the token again';
export const errorTokenOfAnotherClient = (bank: string) => `This token is of another ${bank} client`;
export const errorTokenRequired = 'Token is required';
export const errorNoBankClient = 'This bank is not supported';
export const errorBankInstitution = 'Institution must be a bank';
export const errorBankAccountUnknown = 'The bank did not give this account';
export const errorBankAccountMappedTwice = 'An account can be mapped only once';
export const errorBankAccountInstitution = 'Account must be of the institution of the connection';
export const errorBankAccountCurrency = 'Account must be in the currency of the bank account';
export const errorBankAccountMulti = 'Account must hold several currencies';
export const errorBankCurrencyUnsupported = 'Currency is not supported';
export const errorBankImportFrom = 'Import from must be a date';

const ownerOf = (token: string): string => createHash('sha256').update(token).digest('hex');

const CHARACTERS_OF_A_HEADER = /^[\x21-\x7E]+$/;

const UNAVAILABLE_MESSAGES = {
  demo: 'Bank connections are off while the demo is open',
  'no-encryption': 'This computer cannot encrypt secrets, so a token cannot be saved',
};

type Draft = {
  id: string;
  provider: BankProvider;
  token: string;
  client_name: string;
  accounts: FetchedBankAccount[];
  expiresAt: number;
};

type Task = { link: BankAccountDto; window: SyncWindow };

type Run = {
  cancelled: boolean;
  syncing: BankConnectionState['syncing'];
  done: Promise<void>;
};

class ImportRefused extends Error {}

const problemIssue = (problem: BankProblem, field?: string): Result<never> => {
  const issue: BankIssue = { field, message: problem.kind, problem };
  return { ok: false, issues: [issue] };
};

const refused = (message: string, field?: string): Result<never> => ({ ok: false, issues: [{ field, message }] });

const lastFoursOf = (account: FetchedBankAccount) => account.masked_pans.map((pan) => pan.slice(-4));

const secondsOfDayStart = (day: IsoDate, timeZone: string): number => {
  const start = toUtc(day, '00:00:00', timeZone);
  return Date.parse(`${start.date}T${start.time}Z`) / 1000;
};

const storedDetailsOf = (account: FetchedBankAccount) => ({
  kind: account.kind,
  label: account.label,
  currency: account.currency,
  iban: account.iban,
  last_fours: lastFoursOf(account).join(','),
});

export class BankConnectionService {
  private draft: Draft | null = null;
  private stopped = false;
  private readonly runs = new Map<number, Run>();
  private readonly changedListeners: (() => void)[] = [];
  private readonly writtenListeners: (() => void)[] = [];

  constructor(
    private readonly connections: Repository<BankConnectionDto, BankConnectionInsert>,
    private readonly links: Repository<BankAccountDto, BankAccountInsert>,
    private readonly storedTransactions: ReadRepository<typeof transactions.$inferSelect>,
    private readonly storedStatements: ReadRepository<typeof statements.$inferSelect>,
    private readonly statementRecords: Pick<StatementService, 'record'>,
    private readonly institutions: InstitutionService,
    private readonly accountService: AccountService,
    private readonly cards: CardService,
    private readonly transactionService: TransactionService,
    private readonly banks: Banks,
    private readonly transact: Transact,
    private readonly now: () => Date = () => new Date(),
  ) {}

  onChanged(listener: () => void): void {
    this.changedListeners.push(listener);
  }

  onWritten(listener: () => void): void {
    this.writtenListeners.push(listener);
  }

  state(): BankConnectionsState {
    return {
      unavailable: this.banks.secrets.unavailable(),
      connections: this.stored().map((connection) => this.stateOf(connection)),
    };
  }

  async check(provider: BankProvider, token: string): Promise<Result<BankDraft>> {
    const unavailable = this.banks.secrets.unavailable();
    if (unavailable) return refused(UNAVAILABLE_MESSAGES[unavailable], 'token');
    const client = this.banks.clients[provider];
    if (!client) return refused(errorNoBankClient, 'token');
    const trimmed = token.trim();
    if (!trimmed) return refused(errorTokenRequired, 'token');
    if (!CHARACTERS_OF_A_HEADER.test(trimmed)) return problemIssue({ kind: 'token-refused', retry_at: null }, 'token');
    const id = randomUUID();
    let answer: Awaited<ReturnType<BankClient['client']>>;
    try {
      answer = await client.client({ owner: ownerOf(trimmed), token: trimmed });
    } catch (error) {
      return problemIssue(problemOf(error, this.seconds(), null), 'token');
    }
    this.draft = {
      id,
      provider,
      token: trimmed,
      client_name: answer.name,
      accounts: answer.accounts,
      expiresAt: this.seconds() + DRAFT_LIFETIME_SECONDS,
    };
    return {
      ok: true,
      data: { draft: id, client_name: answer.name, accounts: this.offersOf(provider, answer.accounts) },
    };
  }

  connect(draftId: string, choice: BankConnectChoice): Result<BankConnectionState> {
    const draft = this.draft;
    if (!draft || draft.id !== draftId || draft.expiresAt <= this.seconds()) return refused(errorDraftGone);
    const unavailable = this.banks.secrets.unavailable();
    if (unavailable) return refused(UNAVAILABLE_MESSAGES[unavailable]);
    const written = inTransaction(this.transact, (): Result<number> => {
      const institution = this.institutionFor(choice.institution_id, draft.provider);
      if (!institution.ok) return institution;
      const mappings = this.resolvedMappings(institution.data, draft.accounts, choice.accounts);
      if (!mappings.ok) return mappings;
      const [connection] = this.connections.insert([
        {
          provider: draft.provider,
          institution_id: institution.data,
          secret_key: draft.id,
          client_name: draft.client_name,
        },
      ]).inserted;
      this.links.insert(
        draft.accounts.map((account) => {
          const mapping = mappings.data.get(account.id);
          return {
            connection_id: connection.id,
            provider_account_id: account.id,
            ...storedDetailsOf(account),
            account_id: mapping?.account_id ?? null,
            sync_from: mapping?.sync_from ?? this.firstSyncFrom(draft.provider),
          };
        }),
      );
      this.banks.secrets.write(draft.id, draft.token);
      return { ok: true, data: connection.id };
    });
    if (!written.ok) return written;
    this.draft = null;
    const connection = this.find(written.data) as BankConnectionDto;
    void this.start(connection);
    return { ok: true, data: this.stateOf(connection) };
  }

  accounts(id: number): BankAccountLink[] {
    const connection = this.find(id);
    if (!connection) return [];
    return this.linksOf(id).map((link) => {
      const account: FetchedBankAccount = {
        id: link.provider_account_id,
        kind: link.kind,
        label: link.label,
        currency: link.currency,
        iban: link.iban,
        masked_pans: link.last_fours ? link.last_fours.split(',') : [],
      };
      const [offer] = this.offersOf(connection.provider, [account]);
      return { ...offer, account_id: link.account_id, sync_from: link.sync_from };
    });
  }

  updateAccounts(id: number, mappings: BankAccountMapping[]): Result<BankConnectionState> {
    const connection = this.find(id);
    if (!connection) return refused(errorNotFound(id));
    const links = this.linksOf(id);
    const updated = inTransaction(this.transact, (): Result<null> => {
      const asked = new Set(mappings.map((mapping) => mapping.provider_account_id));
      const kept = links
        .filter((link) => !asked.has(link.provider_account_id) && link.account_id !== null)
        .map((link) => link.account_id as number);
      const offered = links.map(({ provider_account_id, currency, iban, label, kind }) => ({
        id: provider_account_id,
        currency,
        iban,
        label,
        kind,
      }));
      const resolved = this.resolvedMappings(connection.institution_id, offered, mappings, kept);
      if (!resolved.ok) return resolved;
      for (const link of links) {
        const mapping = resolved.data.get(link.provider_account_id);
        if (!mapping) continue;
        const changed = mapping.account_id !== link.account_id || mapping.sync_from !== link.sync_from;
        if (changed) this.links.update([link.id], mapping);
      }
      return { ok: true, data: null };
    });
    if (!updated.ok) return updated;
    this.changed();
    return { ok: true, data: this.stateOf(connection) };
  }

  async changeToken(id: number, token: string): Promise<Result<BankConnectionState>> {
    const connection = this.find(id);
    if (!connection) return refused(errorNotFound(id));
    const unavailable = this.banks.secrets.unavailable();
    if (unavailable) return refused(UNAVAILABLE_MESSAGES[unavailable], 'token');
    const client = this.banks.clients[connection.provider];
    if (!client) return refused(errorNoBankClient, 'token');
    const trimmed = token.trim();
    if (!trimmed) return refused(errorTokenRequired, 'token');
    if (!CHARACTERS_OF_A_HEADER.test(trimmed)) return problemIssue({ kind: 'token-refused', retry_at: null }, 'token');
    let answer: Awaited<ReturnType<BankClient['client']>>;
    try {
      answer = await client.client({ owner: ownerOf(trimmed), token: trimmed });
    } catch (error) {
      return problemIssue(problemOf(error, this.seconds(), null), 'token');
    }
    if (!this.find(id)) return refused(errorNotFound(id));
    const known = new Set(this.linksOf(id).map((link) => link.provider_account_id));
    if (!answer.accounts.some((account) => known.has(account.id)))
      return refused(errorTokenOfAnotherClient(PROVIDERS[connection.provider].title), 'token');
    this.banks.secrets.write(connection.secret_key, trimmed);
    this.connections.update([id], { problem_kind: null, retry_at: null });
    this.changed();
    return { ok: true, data: this.stateOf(this.find(id) as BankConnectionDto) };
  }

  disconnect(id: number): Result<void> {
    const connection = this.find(id);
    if (!connection) return refused(errorNotFound(id));
    this.remove(connection);
    this.changed();
    return { ok: true, data: undefined };
  }

  sync(id: number): Result<BankConnectionState> {
    const connection = this.find(id);
    if (!connection) return refused(errorNotFound(id));
    if (this.waits(connection)) return problemIssue(this.storedProblem(connection) as BankProblem);
    if (!this.banks.secrets.has(connection.secret_key)) return problemIssue({ kind: 'token-missing', retry_at: null });
    void this.start(connection);
    return { ok: true, data: this.stateOf(this.find(id) as BankConnectionDto) };
  }

  async syncDue(): Promise<void> {
    if (this.stopped) return;
    for (const { id } of this.stored()) {
      if (this.stopped) return;
      const connection = this.find(id);
      if (!connection || this.waits(connection) || !this.banks.secrets.has(connection.secret_key)) continue;
      await this.start(connection);
    }
  }

  stop(): void {
    this.stopped = true;
  }

  removeAll(): void {
    for (const connection of this.stored()) this.remove(connection);
    this.draft = null;
    this.changed();
  }

  private remove(connection: BankConnectionDto): void {
    const run = this.runs.get(connection.id);
    if (run) run.cancelled = true;
    this.runs.delete(connection.id);
    this.connections.delete([connection.id]);
    this.banks.secrets.remove(connection.secret_key);
  }

  private start(connection: BankConnectionDto): Promise<void> {
    const running = this.runs.get(connection.id);
    if (running) return running.done;
    if (this.stopped) return Promise.resolve();
    const tasks = this.tasksOf(connection);
    const run: Run = { cancelled: false, syncing: this.syncingOf(connection, tasks[0]), done: Promise.resolve() };
    this.runs.set(connection.id, run);
    this.changed();
    run.done = this.read(connection, run, tasks)
      .catch((error: unknown) => log.error(`Bank sync of connection ${connection.id} failed`, error))
      .finally(() => {
        if (this.runs.get(connection.id) !== run) return;
        this.runs.delete(connection.id);
        if (!this.stopped) this.changed();
      });
    return run.done;
  }

  private async read(connection: BankConnectionDto, run: Run, tasks: Task[]): Promise<void> {
    const halted = () => this.stopped || run.cancelled;
    await Promise.resolve();
    try {
      const token = this.banks.secrets.read(connection.secret_key);
      const client = this.banks.clients[connection.provider];
      if (halted()) return;
      if (token === null) {
        this.connections.update([connection.id], { problem_kind: 'token-missing', retry_at: null });
        return;
      }
      if (!client) return;
      const session: BankSession = { owner: ownerOf(token), token, cancelled: halted };
      const { accounts } = await client.client(session);
      if (halted()) return;
      this.refreshAccounts(connection, accounts);
      const given = new Set(accounts.map((account) => account.id));
      const readable = tasks.filter(({ link }) => given.has(link.provider_account_id));
      let written = 0;
      let unread = 0;
      for (const [index, task] of readable.entries()) {
        run.syncing = this.syncingOf(connection, task);
        const { window, link } = task;
        const { operations, unread: notRead } = await client.operations(
          session,
          link.provider_account_id,
          window.from,
          window.to,
        );
        if (halted()) return;
        const count = this.importWindow(connection, task, operations);
        written += count;
        unread += notRead;
        run.syncing = this.syncingOf(connection, readable[index + 1] ?? task);
        this.changed();
        if (count > 0) for (const listener of this.writtenListeners) listener();
        if (halted()) return;
      }
      this.connections.update([connection.id], {
        last_sync_at: this.seconds(),
        last_sync_written: written,
        last_sync_unread: unread,
        problem_kind: null,
        retry_at: null,
      });
    } catch (error) {
      if (halted()) return;
      if (error instanceof ImportRefused) {
        log.error(error.message);
        this.connections.update([connection.id], { problem_kind: 'unexpected-answer', retry_at: null });
        return;
      }
      const stored = this.find(connection.id);
      const problem = problemOf(error, this.seconds(), stored ? this.storedProblem(stored) : null);
      log.warn(`Bank sync of connection ${connection.id}: ${problem.kind}`);
      this.connections.update([connection.id], {
        problem_kind: problem.kind,
        retry_at: problem.retry_at === null ? null : Date.parse(problem.retry_at) / 1000,
      });
    }
  }

  private importWindow(
    connection: BankConnectionDto,
    { link, window }: Task,
    operations: FetchedBankOperation[],
  ): number {
    const { title, timeZone } = PROVIDERS[connection.provider];
    return this.transact(() => {
      const [current] = this.links.find({ id: link.id });
      if (!current || current.account_id !== link.account_id || current.sync_from !== link.sync_from) return 0;
      const period = { from: fromUtc(window.from, timeZone).date, to: fromUtc(window.to, timeZone).date };
      let written = 0;
      if (operations.length > 0) {
        const account = { id: link.account_id as number, currency: link.currency };
        const imported = this.transactionService.importStatement(
          [statementStepOf(operations, account, { title, timeZone })],
          {
            institution_id: connection.institution_id,
            file_name: `${title} sync`,
            fetched: true,
            period,
            time_zone: timeZone,
            row_order: 'oldest-first',
            dateFormat: DEFAULT_DATE_FORMAT,
            numberFormat: DEFAULT_NUMBER_FORMAT,
          },
        );
        if (!imported.ok)
          throw new ImportRefused(
            `Bank sync of connection ${connection.id}: ${imported.issues.map((issue) => issue.message).join('; ')}`,
          );
        const { imported: created, updated, changed, failed } = imported.data;
        if (failed > 0) log.warn(`Bank sync of connection ${connection.id}: ${failed} operations were not imported`);
        written = created + updated + changed;
      }
      if (operations.length === 0)
        this.statementRecords.record({
          file_name: `${title} sync`,
          institution_id: connection.institution_id,
          fetched: true,
          statements: [{ account_id: link.account_id as number, period, writes: [] }],
        });
      return written;
    });
  }

  private refreshAccounts(connection: BankConnectionDto, accounts: FetchedBankAccount[]): void {
    const stored = new Map(this.linksOf(connection.id).map((link) => [link.provider_account_id, link]));
    this.transact(() => {
      for (const account of accounts) {
        const link = stored.get(account.id);
        if (link) this.links.update([link.id], storedDetailsOf(account));
        else
          this.links.insert([
            {
              connection_id: connection.id,
              provider_account_id: account.id,
              ...storedDetailsOf(account),
              account_id: null,
              sync_from: this.firstSyncFrom(connection.provider),
            },
          ]);
      }
    });
  }

  private tasksOf(connection: BankConnectionDto): Task[] {
    const client = this.banks.clients[connection.provider];
    if (!client) return [];
    const { timeZone } = PROVIDERS[connection.provider];
    const end = secondsOfDayStart(fromUtc(this.seconds(), timeZone).date, timeZone) - 1;
    const lastFullDay = fromUtc(end, timeZone).date;
    return this.linksOf(connection.id)
      .filter((link) => link.account_id !== null)
      .flatMap((link) => {
        const importFrom = secondsOfDayStart(link.sync_from, timeZone);
        const lastRead = this.lastDayReadFrom(link.sync_from, link.account_id as number);
        if (lastRead !== null && lastRead >= lastFullDay) return [];
        const start =
          lastRead === null
            ? importFrom
            : Math.max(importFrom, secondsOfDayStart(lastRead, timeZone) - OVERLAP_SECONDS);
        return syncWindows(start, end, client.maxWindowSeconds).map((window) => ({ link, window }));
      });
  }

  private lastDayReadFrom(importFrom: IsoDate, accountId: number): IsoDate | null {
    const read = this.storedStatements
      .find({ account_id: accountId, origin: 'fetched' })
      .filter((statement) => statement.period_to >= importFrom)
      .sort((a, b) => (a.period_from < b.period_from ? -1 : a.period_from > b.period_from ? 1 : 0));
    let firstDayNotRead = importFrom;
    for (const statement of read) {
      if (statement.period_from > firstDayNotRead) break;
      const after = addDays(statement.period_to, 1);
      if (after > firstDayNotRead) firstDayNotRead = after;
    }
    return firstDayNotRead === importFrom ? null : addDays(firstDayNotRead, -1);
  }

  private syncingOf(connection: BankConnectionDto, task: Task | undefined): BankConnectionState['syncing'] {
    const { timeZone } = PROVIDERS[connection.provider];
    const date = (seconds: number) => fromUtc(seconds, timeZone).date;
    if (!task) return { account: '', from: date(this.seconds()), to: date(this.seconds()) };
    return { account: task.link.label, from: date(task.window.from), to: date(task.window.to) };
  }

  private institutionFor(id: number | null, provider: BankProvider): Result<number> {
    if (id !== null) {
      return this.institutions.get(id)?.kind === 'bank'
        ? { ok: true, data: id }
        : refused(errorBankInstitution, 'institution_id');
    }
    const { title } = PROVIDERS[provider];
    const stored = this.institutions.find(title);
    if (stored) return { ok: true, data: stored.id };
    const created = this.institutions.create({ name: title, kind: 'bank' });
    return created.ok ? { ok: true, data: created.data.id } : created;
  }

  private resolvedMappings(
    institutionId: number,
    offered: Pick<FetchedBankAccount, 'id' | 'currency' | 'iban' | 'label' | 'kind'>[],
    mappings: BankAccountMapping[],
    alreadyMapped: number[] = [],
  ): Result<Map<string, { account_id: number | null; sync_from: IsoDate }>> {
    const byId = new Map(offered.map((account) => [account.id, account]));
    const choices = new Map(this.accountService.choices().map((account) => [account.id, account]));
    const taken = new Set(alreadyMapped);
    const resolved = new Map<string, { account_id: number | null; sync_from: IsoDate }>();
    const fail = (message: string) => refused(message, 'accounts');
    for (const { provider_account_id, account_id, sync_from } of mappings) {
      const bankAccount = byId.get(provider_account_id);
      if (!bankAccount) return fail(errorBankAccountUnknown);
      if (Number.isNaN(Date.parse(sync_from)) || !/^\d{4}-\d{2}-\d{2}$/.test(sync_from))
        return fail(errorBankImportFrom);
      if (account_id === null) {
        resolved.set(provider_account_id, { account_id: null, sync_from });
        continue;
      }
      const multi = bankAccount.kind === 'multi';
      if (bankAccount.currency === null && !multi) return fail(errorBankCurrencyUnsupported);
      let id: number;
      if (account_id === 'new') {
        const created = this.accountService.create({
          institution_id: institutionId,
          name: bankAccount.label.slice(0, MOST_ACCOUNT_NAME_LENGTH).trim(),
          currency: bankAccount.currency,
          iban: bankAccount.iban,
        });
        if (!created.ok) return fail(created.issues.map((issue) => issue.message).join('; '));
        id = created.data.id;
      } else {
        const account = choices.get(account_id);
        if (!account || account.institution_id !== institutionId) return fail(errorBankAccountInstitution);
        if (multi && account.currency !== null) return fail(errorBankAccountMulti);
        if (!multi && account.currency !== null && account.currency !== bankAccount.currency)
          return fail(errorBankAccountCurrency);
        if (bankAccount.iban && !account.iban) {
          const filled = this.accountService.update(account.id, { iban: bankAccount.iban });
          if (!filled.ok) return fail(filled.issues.map((issue) => issue.message).join('; '));
        }
        id = account.id;
      }
      if (taken.has(id)) return fail(errorBankAccountMappedTwice);
      taken.add(id);
      resolved.set(provider_account_id, { account_id: id, sync_from });
    }
    return { ok: true, data: resolved };
  }

  private offersOf(provider: BankProvider, accounts: FetchedBankAccount[]): BankAccountOffer[] {
    const banks = new Set(this.institutions.choices(['bank']).map((institution) => institution.id));
    const choices = this.accountService.choices().filter((account) => banks.has(account.institution_id));
    const named = this.institutions.find(PROVIDERS[provider].title)?.id;
    const cards = this.cards.choices();
    const lastFoursOfAccount = (account: AccountChoice) => [
      ...[account.account_number ?? account.iban].flatMap((number) => (number ? [number.slice(-4)] : [])),
      ...cards.filter((card) => card.account_id === account.id).map((card) => card.last_four),
    ];
    return accounts.map((account) => {
      const last_fours = lastFoursOf(account);
      const sameIban = account.iban
        ? choices.find((choice) => choice.iban?.replace(/\s/g, '').toUpperCase() === account.iban?.toUpperCase())
        : undefined;
      const sameCard = choices.filter(
        (choice) =>
          choice.institution_id === named &&
          choice.currency === account.currency &&
          lastFoursOfAccount(choice).some((four) => last_fours.includes(four)),
      );
      const withoutCurrency = choices.filter((choice) => choice.institution_id === named && choice.currency === null);
      const suggested =
        account.kind === 'multi'
          ? withoutCurrency.length === 1
            ? withoutCurrency[0]
            : undefined
          : (sameIban ?? (sameCard.length === 1 ? sameCard[0] : undefined));
      return {
        provider_account_id: account.id,
        kind: account.kind,
        label: account.label,
        currency: account.currency,
        iban: account.iban,
        last_fours,
        suggested_account_id: suggested?.id ?? null,
        suggested_from: this.importFrom(provider, suggested?.id ?? null),
      };
    });
  }

  importFrom(provider: BankProvider, accountId: number | null): IsoDate {
    if (accountId === null) return this.firstSyncFrom(provider);
    const latest = { page: 1, size: 1 };
    const account = { account_id: accountId };
    const endOf = (...values: Origin[]) =>
      this.storedStatements.list({
        ...latest,
        filter: account,
        oneOf: [{ column: 'origin', values }],
        sort: [{ column: 'period_to', order: 'desc' }],
      }).items[0]?.period_to;
    const [transaction] = this.storedTransactions.list({
      ...latest,
      filter: account,
      sort: [{ column: 'date', order: 'desc' }],
    }).items;
    const [ofFiles, ofSyncs, written] = [endOf('imported', 'manual'), endOf('fetched'), transaction?.date];
    const notBefore = (day: string, ...others: (string | undefined)[]) =>
      others.every((other) => other === undefined || day >= other);
    const dayAfter = (day: string) =>
      new Date(Date.parse(`${day}T00:00:00Z`) + DAY_SECONDS * 1000).toISOString().slice(0, 10);
    if (ofFiles !== undefined && notBefore(ofFiles, ofSyncs, written)) return dayAfter(ofFiles);
    if (ofSyncs !== undefined && notBefore(ofSyncs, written)) return ofSyncs;
    return written === undefined ? this.firstSyncFrom(provider) : dayAfter(written);
  }

  private firstSyncFrom(provider: BankProvider): IsoDate {
    return fromUtc(this.seconds() - FIRST_SYNC_SECONDS, PROVIDERS[provider].timeZone).date;
  }

  private stored(): BankConnectionDto[] {
    return this.connections.find({}).sort((a, b) => a.id - b.id);
  }

  private find(id: number): BankConnectionDto | undefined {
    return this.connections.find({ id })[0];
  }

  private linksOf(connectionId: number): BankAccountDto[] {
    return this.links.find({ connection_id: connectionId }).sort((a, b) => a.id - b.id);
  }

  private storedProblem(connection: BankConnectionDto): BankProblem | null {
    if (connection.problem_kind === null) return null;
    return {
      kind: connection.problem_kind,
      retry_at: connection.retry_at === null ? null : new Date(connection.retry_at * 1000).toISOString(),
    };
  }

  private stateOf(connection: BankConnectionDto): BankConnectionState {
    const links = this.linksOf(connection.id);
    const missing = !this.banks.secrets.has(connection.secret_key);
    return {
      id: connection.id,
      provider: connection.provider,
      institution_id: connection.institution_id,
      institution_name: this.institutions.get(connection.institution_id)?.name ?? '',
      client_name: connection.client_name,
      accounts_synced: links.filter((link) => link.account_id !== null).length,
      accounts_total: links.length,
      syncing: this.runs.get(connection.id)?.syncing ?? null,
      last_sync_at: connection.last_sync_at === null ? null : new Date(connection.last_sync_at * 1000).toISOString(),
      last_sync_written: connection.last_sync_written,
      unread: connection.last_sync_unread,
      problem: missing ? { kind: 'token-missing', retry_at: null } : this.storedProblem(connection),
    };
  }

  private waits(connection: BankConnectionDto): boolean {
    return connection.retry_at !== null && connection.retry_at > this.seconds();
  }

  private seconds(): number {
    return Math.floor(this.now().getTime() / 1000);
  }

  private changed(): void {
    for (const listener of this.changedListeners) listener();
  }
}
