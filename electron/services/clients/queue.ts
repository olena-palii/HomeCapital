import dayjs from 'dayjs';
import { log } from '@logger';

import { ClientError } from './errors';

export type RunOptions = {
  retries?: number;
};

const DEFAULT_THROTTLE_WAIT_MS = 15 * 60_000;
const COOLDOWN_STEPS_MS = [2_000, 30_000, 5 * 60_000, 15 * 60_000];

class Cooldown {
  private consecutiveFailures = 0;

  constructor(
    public until = 0,
    public error?: ClientError,
  ) {}

  recordFailure(err: ClientError, now: number): void {
    this.consecutiveFailures++;
    const lastStepRepeatsUntilSuccess = Math.min(this.consecutiveFailures, COOLDOWN_STEPS_MS.length);
    const step = COOLDOWN_STEPS_MS[lastStepRepeatsUntilSuccess - 1];
    this.until = now + step;
    this.error = err;
  }
}

export class RequestQueue {
  private lastQueuedJobSettled: Promise<unknown> = Promise.resolve();
  private readonly pendingRequestsByKey = new Map<string, Promise<unknown>>();
  private cooldownThrottle?: Cooldown;
  private cooldownWholeService?: Cooldown;
  private readonly cooldownsPerUrl = new Map<string, Cooldown>();

  constructor(private readonly now: () => number = Date.now) {}

  run<T>(key: string, fn: () => Promise<T>, options?: RunOptions): Promise<T> {
    const pending = this.pendingRequestsByKey.get(key);
    if (pending) return pending as Promise<T>;
    const request = this.enqueue(() => this.call(key, fn, options?.retries));
    this.track(key, request);
    return request;
  }

  private enqueue<T>(job: () => Promise<T>): Promise<T> {
    const request = this.lastQueuedJobSettled.then(job);
    this.lastQueuedJobSettled = request.catch(letLaterJobsRunAfterFailure);
    return request;
  }

  private track(key: string, request: Promise<unknown>): void {
    this.pendingRequestsByKey.set(key, request);
    void request.finally(() => this.pendingRequestsByKey.delete(key)).catch(() => {});
  }

  private async call<T>(key: string, fn: () => Promise<T>, retries: number = 0): Promise<T> {
    this.checkCooldowns(key);
    for (let attempt = 0; ; attempt++) {
      try {
        const result = await fn();
        this.resetCooldowns(key);
        return result;
      } catch (err) {
        if (!(err instanceof ClientError)) throw err;
        const retriesUsedUp = attempt == retries;
        const isRetryable = err.kind !== 'throttled';
        if (retriesUsedUp || !isRetryable) {
          this.setCooldown(key, err);
          throw err;
        }
      }
    }
  }

  private setCooldown(key: string, err: ClientError): void {
    const failedMessage = `Request failed (${err.kind}): ${err.message}`;
    const until = (cooldown: Cooldown) => dayjs(cooldown.until).format('HH:mm:ss');
    if (err.kind === 'offline') {
      log.warn(failedMessage);
      return;
    }
    if (err.kind === 'throttled') {
      this.cooldownThrottle = new Cooldown(this.now() + (err.throttleWaitMs ?? DEFAULT_THROTTLE_WAIT_MS), err);
      log.warn(`${failedMessage}. Cooldown for this server until ${until(this.cooldownThrottle)}`);
      return;
    }
    if (err.kind === 'client') {
      const cooldown = this.cooldownsPerUrl.get(key) ?? new Cooldown();
      this.cooldownsPerUrl.set(key, cooldown);
      cooldown.recordFailure(err, this.now());
      log.warn(`${failedMessage}. Cooldown for this URL until ${until(cooldown)}`);
      return;
    }
    const cooldown = (this.cooldownWholeService ??= new Cooldown());
    cooldown.recordFailure(err, this.now());
    log.warn(`${failedMessage}. Cooldown for this server until ${until(cooldown)}`);
  }

  private resetCooldowns(key: string): void {
    this.cooldownThrottle = undefined;
    this.cooldownWholeService = undefined;
    this.cooldownsPerUrl.delete(key);
  }

  private checkCooldowns(key: string) {
    const byPriority = [this.cooldownThrottle, this.cooldownWholeService, this.cooldownsPerUrl.get(key)];
    const cooldown = byPriority.find((c) => c && this.now() < c.until);
    if (!cooldown) return;
    const message = `On cooldown until ${dayjs(cooldown.until).format('HH:mm:ss')} after an earlier failure: ${cooldown.error?.message}`;
    throw new ClientError('cooldown', message, undefined, cooldown.error?.status);
  }
}

function letLaterJobsRunAfterFailure(): void {}

const appWideQueuesByOrigin = new Map<string, RequestQueue>();

export function queueFor(url: string): RequestQueue {
  const origin = new URL(url).origin;
  let queue = appWideQueuesByOrigin.get(origin);
  if (!queue) {
    queue = new RequestQueue();
    appWideQueuesByOrigin.set(origin, queue);
  }
  return queue;
}

export function resetQueues(): void {
  appWideQueuesByOrigin.clear();
}
