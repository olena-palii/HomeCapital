import type { z } from 'zod';
import { ClientError } from './errors';
import { OFFLINE_MESSAGE, isOnline } from './network';
import { queueFor } from './queue';

const DEFAULT_TIMEOUT_MS = 30_000;
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_INTERNAL_SERVER_ERROR = 500;

export type HttpOptions<T = unknown> = {
  timeoutMs?: number;
  json?: boolean;
  schema?: z.ZodType<T>;
  retries?: number;
  owner?: string;
  minIntervalMs?: number;
  cancelled?: () => boolean;
};

export function queueRequest(url: string, init?: RequestInit, options: HttpOptions = {}): Promise<unknown> {
  const key = options.owner === undefined ? url : `${options.owner} ${url}`;
  return queueFor(url).run(key, () => httpRequest(url, init, options), {
    retries: options.retries,
    cancelled: options.cancelled,
    spacing:
      options.minIntervalMs === undefined ? undefined : { owner: options.owner ?? '', ms: options.minIntervalMs },
  });
}

async function httpRequest(url: string, init: RequestInit | undefined, options: HttpOptions): Promise<unknown> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, json = true, schema } = options;
  if (!isOnline()) throw new ClientError('offline', OFFLINE_MESSAGE);
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch (noResponseArrived) {
    const message = noResponseArrived instanceof Error ? noResponseArrived.message : String(noResponseArrived);
    throw new ClientError('unreachable', message);
  }
  if (res.status === HTTP_TOO_MANY_REQUESTS) {
    throw new ClientError('throttled', `HTTP ${HTTP_TOO_MANY_REQUESTS} ${url}`, parseThrottleWaitMs(res));
  }
  if (res.status > HTTP_INTERNAL_SERVER_ERROR)
    throw new ClientError('server', `HTTP ${res.status} ${url}`, undefined, res.status);
  if (!res.ok) throw new ClientError('client', `HTTP ${res.status} ${url}`, undefined, res.status);
  if (!json) return res;
  const text = await res.text();
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new ClientError('client', `Invalid JSON from ${url}:\n${text}`);
  }
  if (!schema) return body;
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new ClientError('client', `Unexpected response from ${url}:\n${parsed.error.message}`);
  return parsed.data;
}

function parseThrottleWaitMs(throttledResponse: Response): number | undefined {
  const secondsOrDate = throttledResponse.headers.get('Retry-After');
  const isMissingOrEmpty = !secondsOrDate;
  if (isMissingOrEmpty) return undefined;
  const seconds = Number(secondsOrDate);
  if (Number.isFinite(seconds)) return seconds >= 0 ? seconds * 1000 : undefined;
  const date = Date.parse(secondsOrDate);
  return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now());
}

const GET_RETRIES = 1;

export function httpGet<T>(url: string, options?: HttpOptions<T>): Promise<T> {
  return queueRequest(url, { method: 'GET' }, { retries: GET_RETRIES, ...options }) as Promise<T>;
}
