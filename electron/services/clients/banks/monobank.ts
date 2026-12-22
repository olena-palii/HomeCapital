import { z } from 'zod';
import { queueRequest } from '../http';
import { BankAnswerIncomplete } from './client';
import type { BankClient, BankSession, FetchedBankAccount, FetchedBankOperation, FetchedOperations } from './client';

const MONOBANK_URL = 'https://api.monobank.ua';
const ONE_REQUEST_PER_TOKEN_MS = 61_000;
const PAGE_SIZE = 500;
const MOST_REQUESTS_PER_WINDOW = 50;
const LONGEST_WINDOW_SECONDS = 2_682_000;
const USUAL_MINOR_DIGITS = 2;

type Currency = { code: string; minorDigits: number };

const CURRENCIES: Record<number, Currency> = {
  980: { code: 'UAH', minorDigits: 2 },
  840: { code: 'USD', minorDigits: 2 },
  978: { code: 'EUR', minorDigits: 2 },
  985: { code: 'PLN', minorDigits: 2 },
  826: { code: 'GBP', minorDigits: 2 },
  756: { code: 'CHF', minorDigits: 2 },
  203: { code: 'CZK', minorDigits: 2 },
  392: { code: 'JPY', minorDigits: 0 },
};

const accountSchema = z.object({
  id: z.string(),
  type: z.string(),
  currencyCode: z.number(),
  maskedPan: z.array(z.string()).optional(),
  iban: z.string().optional(),
});

const jarSchema = z.object({
  id: z.string(),
  title: z.string(),
  currencyCode: z.number(),
});

const clientInfoSchema = z.object({
  name: z.string(),
  accounts: z.array(accountSchema),
  jars: z.array(jarSchema).optional(),
});

const statementSchema = z.array(
  z.object({
    id: z.string(),
    time: z.number(),
    description: z.string().optional(),
    mcc: z.number().optional(),
    hold: z.boolean(),
    amount: z.number(),
    operationAmount: z.number(),
    currencyCode: z.number(),
    commissionRate: z.number().optional(),
    balance: z.number().optional(),
    comment: z.string().optional(),
    counterName: z.string().optional(),
    counterIban: z.string().optional(),
  }),
);

type StatementItem = z.infer<typeof statementSchema>[number];

function inUnits(minor: number, currency: Currency | undefined): number {
  return minor / 10 ** (currency?.minorDigits ?? USUAL_MINOR_DIGITS);
}

function accountOf(account: z.infer<typeof accountSchema>): FetchedBankAccount {
  const currency = CURRENCIES[account.currencyCode]?.code ?? null;
  const masked_pans = account.maskedPan ?? [];
  const lastFour = masked_pans[0]?.slice(-4);
  const name = currency === null ? account.type : `${account.type} ${currency}`;
  return {
    id: account.id,
    kind: 'account',
    label: lastFour ? `${name} •• ${lastFour}` : name,
    currency,
    iban: account.iban || null,
    masked_pans,
  };
}

function jarOf(jar: z.infer<typeof jarSchema>): FetchedBankAccount {
  const currency = CURRENCIES[jar.currencyCode]?.code ?? null;
  return { id: jar.id, kind: 'jar', label: jar.title, currency, iban: null, masked_pans: [] };
}

function purchaseOf(item: StatementItem, accountCurrency: number | undefined): FetchedBankOperation['purchase'] {
  const currency = CURRENCIES[item.currencyCode];
  if (accountCurrency === undefined || item.currencyCode === accountCurrency || !currency) return null;
  return { amount: inUnits(item.operationAmount, currency), currency: currency.code };
}

function operationOf(item: StatementItem, accountCurrency: number | undefined): FetchedBankOperation {
  const currency = accountCurrency === undefined ? undefined : CURRENCIES[accountCurrency];
  return {
    id: item.id,
    time: item.time,
    amount: inUnits(item.amount, currency),
    currency: null,
    description: item.description ?? '',
    pending: item.hold,
    status: null,
    direction: null,
    type: null,
    comment: item.comment || null,
    mcc: item.mcc ?? null,
    purchase: purchaseOf(item, accountCurrency),
    commission: item.commissionRate ? inUnits(item.commissionRate, currency) : null,
    balance_after: item.balance === undefined ? null : inUnits(item.balance, currency),
    counterparty: item.counterName || null,
    counterparty_account: item.counterIban || null,
  };
}

export class MonobankClient implements BankClient {
  readonly maxWindowSeconds = LONGEST_WINDOW_SECONDS;
  private readonly currencyOfAccount = new Map<string, number>();

  async client(session: BankSession) {
    const body = await this.get('/personal/client-info', session, clientInfoSchema);
    const jars = body.jars ?? [];
    for (const account of [...body.accounts, ...jars]) this.currencyOfAccount.set(account.id, account.currencyCode);
    return { name: body.name, accounts: [...body.accounts.map(accountOf), ...jars.map(jarOf)] };
  }

  async operations(session: BankSession, accountId: string, from: number, to: number): Promise<FetchedOperations> {
    const byId = new Map<string, FetchedBankOperation>();
    let until = to;
    for (let request = 1; ; request++) {
      if (request > MOST_REQUESTS_PER_WINDOW) throw new BankAnswerIncomplete();
      const page = await this.get(
        `/personal/statement/${encodeURIComponent(accountId)}/${from}/${until}`,
        session,
        statementSchema,
      );
      for (const item of page) byId.set(item.id, operationOf(item, this.currencyOfAccount.get(accountId)));
      if (page.length < PAGE_SIZE) break;
      const oldest = Math.min(...page.map((item) => item.time));
      if (oldest >= until) throw new BankAnswerIncomplete();
      until = oldest;
    }
    const operations = [...byId.values()].filter((o) => o.time >= from && o.time <= to).sort((a, b) => a.time - b.time);
    return { operations, unread: 0 };
  }

  private get<T>(path: string, { owner, token, cancelled }: BankSession, schema: z.ZodType<T>): Promise<T> {
    return queueRequest(
      `${MONOBANK_URL}${path}`,
      { method: 'GET', headers: { 'X-Token': token }, redirect: 'error' },
      { schema, retries: 0, owner, minIntervalMs: ONE_REQUEST_PER_TOKEN_MS, cancelled },
    ) as Promise<T>;
  }
}
