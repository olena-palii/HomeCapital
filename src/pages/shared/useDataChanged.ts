import { useEffect, useState } from 'react';

export type DataChanged = {
  /** True after `data-changed` arrived, until the page loads its data again. */
  stale: boolean;
  /** The page loads its data again: the notice goes away. */
  clear: () => void;
};

/** Whether two deps lists hold the same values. */
function sameDeps(a: unknown[], b: unknown[]): boolean {
  return a.length === b.length && a.every((value, index) => Object.is(value, b[index]));
}

/**
 * Whether rates written in the background changed the converted amounts the page shows (user-interface.md 4.9). An
 * event never loads anything: the page keeps its numbers until it loads its data again.
 * @param deps - what the data of the page depends on, for example `[year, currency]`: a change clears `stale` in the
 *   same render, since the page loads its data again.
 */
export function useDataChanged(deps: unknown[] = []): DataChanged {
  const [stale, setStale] = useState(false);
  const [shownDeps, setShownDeps] = useState(deps);
  // Cleared in the same render as `deps`, so the notice never shows over the newly loaded numbers.
  if (!sameDeps(shownDeps, deps)) {
    setShownDeps(deps);
    setStale(false);
  }

  useEffect(() => window.api.onDataChanged(() => setStale(true)), []);
  return { stale, clear: () => setStale(false) };
}
