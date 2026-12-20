export class SyncTracker<K> {
  private workInProgress: Promise<unknown> | null = null;
  private readonly downloadsByKey = new Map<K, number>();
  private readonly listeners: (() => void)[] = [];

  run<R>(work: () => Promise<R>): Promise<R> {
    this.workInProgress ??= work().finally(() => {
      this.workInProgress = null;
    });
    return this.workInProgress as Promise<R>;
  }

  runAfter<R>(workThatSeesChangesMadeMeanwhile: () => Promise<R>): Promise<R> {
    const prior = this.workInProgress;
    if (!prior) return this.run(workThatSeesChangesMadeMeanwhile);
    const runOncePriorEnded = () => this.run(workThatSeesChangesMadeMeanwhile);
    return prior.then(runOncePriorEnded, runOncePriorEnded);
  }

  start(keys: K[]): void {
    const before = this.downloadsByKey.size;
    for (const key of new Set(keys)) this.downloadsByKey.set(key, (this.downloadsByKey.get(key) ?? 0) + 1);
    if (this.downloadsByKey.size !== before) this.notify();
  }

  end(keysTheDownloadStarted: K[]): void {
    const before = this.downloadsByKey.size;
    for (const key of new Set(keysTheDownloadStarted)) {
      const left = (this.downloadsByKey.get(key) ?? 1) - 1;
      if (left > 0) this.downloadsByKey.set(key, left);
      else this.downloadsByKey.delete(key);
    }
    if (this.downloadsByKey.size !== before) this.notify();
  }

  isSyncing(keyOrAnyWhenLeftOut?: K): boolean {
    if (keyOrAnyWhenLeftOut === undefined) return this.downloadsByKey.size > 0;
    return this.downloadsByKey.has(keyOrAnyWhenLeftOut);
  }

  onChanged(calledWhenTheSetOfKeysChanges: () => void): void {
    this.listeners.push(calledWhenTheSetOfKeysChanges);
  }

  private notify(): void {
    for (const listener of this.listeners) listener();
  }
}
