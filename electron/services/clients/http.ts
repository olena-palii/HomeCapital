import type { z } from 'zod';
import { ClientError } from './errors';
import { OFFLINE_MESSAGE, isOnline } from './network';
import { queueFor } from './queue';

/** Timeout for a request. */
const DEFAULT_TIMEOUT_MS = 30_000;

/** Request settings that are not part of fetch. `T` is the validated body type, inferred from `schema`. */
export type HttpOptions<T = unknown> = {
  /** Abort after this many milliseconds/ */
  timeoutMs?: number;
  /** Parse the body as JSON. */
  json?: boolean;
  /** Validate the parsed JSON body. */
  schema?: z.ZodType<T>;
  /** How many more times to send right away when the request fails. */
  retries?: number;
};

/**
 * Sends one HTTP request through the app-wide queue of its server (see `queueFor`).
 * So all calls are queued and classify failures the same way.
 * Identical URLs already queued or running share one call and its result.
 * @param url - absolute URL; also the queue key.
 * @param init - fetch options such as method, headers, and body (default: a plain GET).
 * @param options - request settings that are not part of fetch.
 * @returns the parsed JSON body of a 2xx response, or the raw Response when `json` is false.
 * @throws ClientError for any failure, including while the server's queue waits after an earlier failure.
 */
export function queueRequest(url: string, init?: RequestInit, options: HttpOptions = {}): Promise<unknown> {
  return queueFor(url).run(url, () => httpRequest(url, init, options), { retries: options.retries });
}

/**
 * Sends one HTTP request with a timeout, without queueing.
 * @param url - absolute URL.
 * @param init - fetch options.
 * @param options - request settings that are not part of fetch.
 * @returns see `httpRequest`.
 * @throws ClientError for any failure.
 */
async function httpRequest(url: string, init: RequestInit | undefined, options: HttpOptions): Promise<unknown> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, json = true, schema } = options;
  if (!isOnline()) throw new ClientError('offline', OFFLINE_MESSAGE);
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch (err) {
    // fetch rejects only when no HTTP response arrived.
    throw new ClientError('unreachable', err instanceof Error ? err.message : String(err));
  }
  if (res.status === 429) throw new ClientError('throttled', `HTTP 429 ${url}`, parseThrottleWaitMs(res));
  if (res.status > 500) throw new ClientError('server', `HTTP ${res.status} ${url}`);
  if (!res.ok) throw new ClientError('client', `HTTP ${res.status} ${url}`);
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

/**
 * Parse from response headers for how long the server asks us to wait before retrying.
 * The `Retry-After` header comes as seconds (`120`) or date (`Fri, 09 Oct 2026 12:00:30 GMT`).
 * @param res - the fetch Response that came back with status 429 (Too Many Requests).
 * @returns milliseconds to wait (0 for a date already passed), or undefined when the header is missing or unreadable.
 */
function parseThrottleWaitMs(res: Response): number | undefined {
  const header = res.headers.get('Retry-After');
  if (!header) return undefined; // missing or empty; Number() would turn both into 0
  const seconds = Number(header); // NaN when the header is not a valid number
  if (Number.isFinite(seconds)) return seconds >= 0 ? seconds * 1000 : undefined;
  const date = Date.parse(header); // NaN when the text is not a valid date
  return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now());
}

/**
 * GET through `httpRequest`, retried once by default since GET is safe to repeat.
 * @param url - absolute URL.
 * @param options - request settings that are not part of fetch.
 * @returns the parsed JSON body of a 2xx response, or the raw Response when `json` is false.
 * @throws ClientError for any failure.
 */
export function httpGet<T>(url: string, options?: HttpOptions<T>): Promise<T> {
  return queueRequest(url, { method: 'GET' }, { retries: 1, ...options }) as Promise<T>;
}
