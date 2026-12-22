import { z } from 'zod';
import { queueRequest } from '../http';
import { BankAnswerIncomplete } from './client';
import type { BankClient, BankSession, FetchedBankAccount, FetchedBankOperation, FetchedOperations } from './client';

const WISE_URL = 'https://api.wise.com';
const ACTIVITIES_PAGE = 100;
const MOST_PAGES_PER_WINDOW = 200;
const POLITE_INTERVAL_MS = 1000;
const LAST_MILLISECOND = 999;
const LONGEST_WINDOW_SECONDS = 31 * 24 * 60 * 60;

const profilesSchema = z.array(
  z.object({
    id: z.union([z.number(), z.string()]),
    type: z.string(),
    fullName: z.string(),
    currentState: z.string(),
  }),
);

const activitySchema = z.object({
  id: z.string(),
  type: z.string(),
  resource: z.object({ type: z.string(), id: z.union([z.string(), z.number()]).transform(String) }),
  title: z.string().default(''),
  description: z.string().default(''),
  primaryAmount: z.string().default(''),
  secondaryAmount: z.string().default(''),
  status: z.string(),
  createdOn: z.string(),
  updatedOn: z.string().default(''),
});

const activitiesSchema = z.object({
  cursor: z.string().nullable().optional(),
  activities: z.array(activitySchema),
});

const AMOUNT = /^(?:<(positive|negative)>)?\s*([+-])?\s*([\d,]+(?:\.\d+)?)\s+([A-Z]{3})\s*(?:<\/\1>)?$/;

const GROUPS_OF_THREE_OR_UNGROUPED = /^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/;

type ActivityAmount = { amount: number; currency: string; sign: 'in' | 'out' | null };

export function activityAmount(text: string): ActivityAmount | null {
  const trimmed = text.trim();
  const match = AMOUNT.exec(trimmed);
  if (!match) return null;
  const [, tag, sign, digits, currency] = match;
  if (tag && !trimmed.endsWith(`</${tag}>`)) return null;
  if (!GROUPS_OF_THREE_OR_UNGROUPED.test(digits)) return null;
  const amount = Number(digits.replace(/,/g, ''));
  if (!Number.isFinite(amount)) return null;
  const direction = tag === 'positive' || sign === '+' ? 'in' : tag === 'negative' || sign === '-' ? 'out' : null;
  return { amount, currency, sign: direction };
}

export type WiseActivity = z.infer<typeof activitySchema>;

const KNOWN_TYPES = ['CARD_PAYMENT', 'TRANSFER', 'INTERBALANCE', 'BALANCE_CASHBACK', 'CASH_WITHDRAWAL', 'CARD_ORDER'];
const TAGS = /<\/?(?:strong|positive|negative|strikethrough)>/g;
const MICRO = 1e8;
const BALANCES = /^[A-Z]{3}(?:\s*,\s*[A-Z]{3})+$/;

const secondsOf = (created: string): number => Math.floor(Date.parse(created) / 1000);

const rounded = (value: number): number => Math.round(value * MICRO) / MICRO;

type Counted = { operations: FetchedBankOperation[]; unread: 0 | 1 };

const NOTHING: Counted = { operations: [], unread: 0 };
const UNREAD: Counted = { operations: [], unread: 1 };

export function operationsOf(activity: WiseActivity): Counted {
  if (activity.status !== 'COMPLETED') return NOTHING;
  if (!KNOWN_TYPES.includes(activity.type)) return UNREAD;
  if (!activity.primaryAmount.trim()) return NOTHING;
  const first = activityAmount(activity.primaryAmount);
  const other = activity.secondaryAmount.trim();
  const second = other ? activityAmount(other) : null;
  const balances = !second && BALANCES.test(other) ? other.split(',').map((code) => code.trim()) : null;
  if (!first || (other && !second && !balances)) return UNREAD;
  const title = activity.title.replace(TAGS, '').trim();
  const make = (
    direction: 'OUT' | 'IN' | 'NEUTRAL',
    amount: number,
    currency: string,
    over: Partial<FetchedBankOperation> = {},
  ): FetchedBankOperation => ({
    id: `${activity.resource.type}-${activity.resource.id}`,
    time: secondsOf(activity.createdOn),
    amount,
    currency,
    description: title,
    pending: false,
    status: 'COMPLETED',
    direction,
    type: activity.type,
    comment: activity.description.trim() || null,
    mcc: null,
    purchase: null,
    commission: null,
    balance_after: null,
    counterparty: activity.type === 'TRANSFER' ? title : null,
    counterparty_account: null,
    ...over,
  });
  if (balances) {
    if (activity.type === 'INTERBALANCE' || first.sign === 'in' || !balances.includes(first.currency)) return UNREAD;
    if (first.amount === 0) return NOTHING;
    const note = `Paid from ${balances.join(', ')}: a statement file gives the amount of each`;
    const said = activity.description.trim();
    return {
      operations: [make('OUT', -first.amount, first.currency, { comment: said ? `${said}. ${note}` : note })],
      unread: 0,
    };
  }
  if (activity.type === 'INTERBALANCE') {
    if (first.amount === 0 || second?.amount === 0) return NOTHING;
    if (!second || second.currency === first.currency) return UNREAD;
    return {
      operations: [
        make('NEUTRAL', -second.amount, second.currency, {
          purchase: { amount: -first.amount, currency: first.currency },
        }),
        make('NEUTRAL', first.amount, first.currency, {
          purchase: { amount: second.amount, currency: second.currency },
        }),
      ],
      unread: 0,
    };
  }
  if (first.sign === 'in') {
    if (first.amount === 0) return NOTHING;
    return { operations: [make('IN', first.amount, first.currency)], unread: 0 };
  }
  if (!second) {
    if (first.amount === 0) return NOTHING;
    return { operations: [make('OUT', -first.amount, first.currency)], unread: 0 };
  }
  if (second.currency === first.currency) {
    const larger = Math.max(first.amount, second.amount);
    if (larger === 0) return NOTHING;
    const commission = rounded(Math.abs(first.amount - second.amount));
    return {
      operations: [make('OUT', -larger, first.currency, { commission: commission === 0 ? null : commission })],
      unread: 0,
    };
  }
  if (second.amount === 0) return NOTHING;
  return {
    operations: [
      make('OUT', -second.amount, second.currency, { purchase: { amount: -first.amount, currency: first.currency } }),
    ],
    unread: 0,
  };
}

export class WiseClient implements BankClient {
  readonly maxWindowSeconds = LONGEST_WINDOW_SECONDS;

  async client(session: BankSession): Promise<{ name: string; accounts: FetchedBankAccount[] }> {
    const profiles = (await this.get('/v2/profiles', session, profilesSchema)).filter(
      (profile) => profile.currentState === 'VISIBLE',
    );
    const named = profiles.find((profile) => profile.type === 'PERSONAL') ?? profiles[0];
    return {
      name: named?.fullName ?? '',
      accounts: profiles.map((profile) => ({
        id: String(profile.id),
        kind: 'multi',
        label: profile.type === 'PERSONAL' ? 'Personal' : profile.fullName,
        currency: null,
        iban: null,
        masked_pans: [],
      })),
    };
  }

  async operations(session: BankSession, accountId: string, from: number, to: number): Promise<FetchedOperations> {
    const byActivity = new Map<string, Counted & { time: number }>();
    let cursor: string | null = null;
    for (let request = 1; ; request++) {
      if (request > MOST_PAGES_PER_WINDOW) throw new BankAnswerIncomplete();
      const query = new URLSearchParams({
        size: String(ACTIVITIES_PAGE),
        since: new Date(from * 1000).toISOString(),
        until: new Date(to * 1000 + LAST_MILLISECOND).toISOString(),
      });
      if (cursor !== null) query.set('nextCursor', cursor);
      const answer = await this.get(
        `/2026Q4/profiles/${encodeURIComponent(accountId)}/activities?${query.toString()}`,
        session,
        activitiesSchema,
      );
      for (const activity of answer.activities) {
        const time = secondsOf(activity.createdOn);
        if (time >= from && time <= to && !byActivity.has(activity.id))
          byActivity.set(activity.id, { ...operationsOf(activity), time });
      }
      const next = answer.cursor ?? null;
      if (next === null) break;
      if (next === cursor) throw new BankAnswerIncomplete();
      cursor = next;
    }
    const given = [...byActivity.values()].sort((a, b) => a.time - b.time);
    return {
      operations: given.flatMap((each) => each.operations),
      unread: given.reduce((n, each) => n + each.unread, 0),
    };
  }

  private get<T>(path: string, { owner, token, cancelled }: BankSession, schema: z.ZodType<T>): Promise<T> {
    return queueRequest(
      `${WISE_URL}${path}`,
      { method: 'GET', headers: { Authorization: `Bearer ${token}` }, redirect: 'error' },
      { schema, retries: 0, owner, minIntervalMs: POLITE_INTERVAL_MS, cancelled },
    ) as Promise<T>;
  }
}
