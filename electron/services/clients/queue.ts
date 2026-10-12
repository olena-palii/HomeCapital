import dayjs from 'dayjs';
import { log } from '@logger';

import { ClientError } from './errors';

/** How the queue runs one request. */
export type RunOptions = {
  /** How many more times to call the request right away when it fails. */
  retries?: number;
};

/** How long every call is blocked after a 429 without suggested Retry-After. */
const THROTTLE_WAIT_MS = 15 * 60_000;
/** Cooldown after each failure in a row; the last step repeats until a success. */
const COOLDOWN_STEPS_MS = [2_000, 30_000, 5 * 60_000, 15 * 60_000];

/** A timed block that grows with every failure in a row. */
class Cooldown {
  /** Failures in a row so far. */
  private failures = 0;

  /**
   * @param until - timestamp when the block ends; a new cooldown blocks nothing.
   * @param error - the failure that started the block.
   */
  constructor(
    public until = 0,
    public error?: ClientError,
  ) {}

  /**
   * Counts one more failure in a row and extends the block one step, capped at the last step.
   * @param err - the new failure.
   * @param now - current timestamp.
   */
  next(err: ClientError, now: number): void {
    this.failures++;
    const step = COOLDOWN_STEPS_MS[Math.min(this.failures, COOLDOWN_STEPS_MS.length) - 1];
    this.until = now + step;
    this.error = err;
  }
}

/**
 * Runs third-party requests one at a time, in call order.
 * Identical requests (same key) that are already queued or running share one call and its result.
 * After a failure the queue waits before calling again, depending on the error kind:
 * - throttled blocks every call for Retry-After;
 * - unreachable and server errors start a growing cooldown for every call;
 * - client errors start a growing cooldown for that key only;
 * - offline is never stored.
 */
export class RequestQueue {
  /** The tail is the end of the queue. It holds a promise that settles when the last queued call finishes */
  private tail: Promise<unknown> = Promise.resolve();
  /** Track pending requests by their key, so identical requests share one call; removed once settled. */
  private readonly pendingRequests = new Map<string, Promise<unknown>>();
  /** Whole-service wait after a 429; checked before other cooldowns. */
  private cooldownThrottle?: Cooldown;
  /** Whole-service cooldown after unreachable and server errors. */
  private cooldownWholeService?: Cooldown;
  /** Per-url cooldowns after `client` errors, so one broken URL doesn't block unrelated requests. */
  private readonly cooldownsPerUrl = new Map<string, Cooldown>();

  /** @param now - clock (default: the real one). */
  constructor(private readonly now: () => number = Date.now) {}

  /**
   * Runs `fn` after every previously queued call has settled, or joins the pending call with the same key.
   * While the queue is blocked, rejects immediately and does not call `fn`.
   * @param key - identifies the request; equal keys mean identical requests.
   * @param fn - the request.
   * @param options - how the queue runs one request.
   * @returns the request's result.
   */
  run<T>(key: string, fn: () => Promise<T>, options?: RunOptions): Promise<T> {
    const pending = this.pendingRequests.get(key);
    if (pending) return pending as Promise<T>;
    const request = this.enqueue(() => this.call(key, fn, options?.retries));
    this.track(key, request);
    return request;
  }

  /**
   * Adds `job` to the end of the queue: it starts once every earlier job has settled.
   * @param job - the work to run in turn.
   * @returns the job's result.
   */
  private enqueue<T>(job: () => Promise<T>): Promise<T> {
    const request = this.tail.then(job);
    // A failed job must not stop the jobs after it; its caller still gets the error through `request`.
    this.tail = request.catch(() => {});
    return request;
  }

  /**
   * Stores a pending request so callers using the same key can reuse it.
   * Removes the request when it succeeds or fails.
   * @param key - the request's key.
   * @param request - the queued request.
   */
  private track(key: string, request: Promise<unknown>): void {
    this.pendingRequests.set(key, request);
    void request.finally(() => this.pendingRequests.delete(key)).catch(() => {});
  }

  /**
   * Calls `fn` unless blocked, and records a wait when it fails.
   * @param key - identifies the request.
   * @param fn - the request.
   * @param retries - how many more times to call `fn` right away when it fails.
   * @returns the request's result.
   */
  private async call<T>(key: string, fn: () => Promise<T>, retries: number = 0): Promise<T> {
    this.checkCooldowns(key);
    // Ends inside: returns on success, throws on the last attempt or a non-retryable error.
    for (let attempt = 0; ; attempt++) {
      try {
        const result = await fn();
        this.resetCooldowns(key);
        return result;
      } catch (err) {
        if (!(err instanceof ClientError)) throw err;
        if (attempt == retries || err.kind === 'throttled') {
          this.setCooldown(key, err);
          throw err;
        }
      }
    }
  }

  /**
   * Sets a cooldown for the key or the whole service based on the error kind, and logs the failure with it.
   * @param key - the failed request's key.
   * @param err - the classified failure.
   */
  private setCooldown(key: string, err: ClientError): void {
    const failedMessage = `Request failed (${err.kind}): ${err.message}`;
    const until = (cooldown: Cooldown) => dayjs(cooldown.until).format('HH:mm:ss');
    if (err.kind === 'offline') {
      log.warn(failedMessage);
      return;
    }
    if (err.kind === 'throttled') {
      this.cooldownThrottle = new Cooldown(this.now() + (err.throttleWaitMs ?? THROTTLE_WAIT_MS), err);
      log.warn(`${failedMessage}. Cooldown for this server until ${until(this.cooldownThrottle)}`);
      return;
    }
    if (err.kind === 'client') {
      const cooldown = this.cooldownsPerUrl.get(key) ?? new Cooldown();
      this.cooldownsPerUrl.set(key, cooldown);
      cooldown.next(err, this.now());
      log.warn(`${failedMessage}. Cooldown for this URL until ${until(cooldown)}`);
      return;
    }
    const cooldown = (this.cooldownWholeService ??= new Cooldown());
    cooldown.next(err, this.now());
    log.warn(`${failedMessage}. Cooldown for this server until ${until(cooldown)}`);
  }

  /**
   * Resets the service cooldown and the key's cooldown.
   * @param key - identifies the request whose cooldowns should be reset.
   */
  private resetCooldowns(key: string): void {
    this.cooldownThrottle = undefined;
    this.cooldownWholeService = undefined;
    this.cooldownsPerUrl.delete(key);
  }

  /**
   * Checks if the key is currently on cooldown and throws a `cooldown` error if so.
   */
  private checkCooldowns(key: string) {
    const cooldowns = [this.cooldownThrottle, this.cooldownWholeService, this.cooldownsPerUrl.get(key)];
    const cooldown = cooldowns.find((c) => c && this.now() < c.until);
    if (!cooldown) return;
    const message = `On cooldown until ${dayjs(cooldown.until).format('HH:mm:ss')} after an earlier failure: ${cooldown.error?.message}`;
    throw new ClientError('cooldown', message);
  }
}

/** One queue per server origin, shared by the whole app until restart. */
const queues = new Map<string, RequestQueue>();

/**
 * The app-wide queue for the server that `url` points to. Every URL with the same origin shares it.
 * @param url - absolute URL.
 * @returns the origin's queue, created on first use.
 */
export function queueFor(url: string): RequestQueue {
  const origin = new URL(url).origin;
  let queue = queues.get(origin);
  if (!queue) {
    queue = new RequestQueue();
    queues.set(origin, queue);
  }
  return queue;
}

/** Drops every queue with its waits and cooldowns. For tests only. */
export function resetQueues(): void {
  queues.clear();
}
