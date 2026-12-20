/**
 * What a sync shares, whatever it downloads: at most one run at a time, and the keys being downloaded (currencies,
 * stocks) with listeners told whenever that set changes.
 */
export class SyncTracker<K> {
  /** The work in progress; a `run` call while it runs shares its result. */
  private running: Promise<unknown> | null = null;
  private readonly downloadsByKey = new Map<K, number>();
  private readonly listeners: (() => void)[] = [];

  /** Runs the work, unless work is already running: then the caller gets the result of the running work. */
  run<R>(work: () => Promise<R>): Promise<R> {
    this.running ??= work().finally(() => {
      this.running = null;
    });
    return this.running as Promise<R>;
  }

  /**
   * Runs the work now, or after the work in progress has ended, so it sees what changed meanwhile.
   * @returns the result of the work that ran after the work in progress.
   */
  runAfter<R>(work: () => Promise<R>): Promise<R> {
    const prior = this.running;
    if (!prior) return this.run(work);
    const ended = () => this.run(work);
    return prior.then(ended, ended);
  }

  /**
   * Marks keys as being downloaded; a key stays so until every download that marked it has ended.
   * @param keys - what a download is about to fetch; repeats count once per download.
   */
  start(keys: K[]): void {
    const before = this.downloadsByKey.size;
    for (const key of new Set(keys)) this.downloadsByKey.set(key, (this.downloadsByKey.get(key) ?? 0) + 1);
    if (this.downloadsByKey.size !== before) this.notify();
  }

  /**
   * Ends what `start` marked for one download.
   * @param keys - the same keys the download marked.
   */
  end(keys: K[]): void {
    const before = this.downloadsByKey.size;
    for (const key of new Set(keys)) {
      const left = (this.downloadsByKey.get(key) ?? 1) - 1;
      if (left > 0) this.downloadsByKey.set(key, left);
      else this.downloadsByKey.delete(key);
    }
    if (this.downloadsByKey.size !== before) this.notify();
  }

  /**
   * Whether a key is being downloaded.
   * @param key - the key; left out, whether any key is.
   */
  isSyncing(key?: K): boolean {
    return key === undefined ? this.downloadsByKey.size > 0 : this.downloadsByKey.has(key);
  }

  /** Registers a listener called whenever a download starts or ends, that is when the set of keys changes. */
  onChanged(listener: () => void): void {
    this.listeners.push(listener);
  }

  private notify(): void {
    for (const listener of this.listeners) listener();
  }
}
