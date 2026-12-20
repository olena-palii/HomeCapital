import { useEffect, useState } from 'react';

export type DataChanged = {
  stale: boolean;
  clear: () => void;
};

function sameDeps(a: unknown[], b: unknown[]): boolean {
  return a.length === b.length && a.every((value, index) => Object.is(value, b[index]));
}

export function useDataChanged(deps: unknown[] = []): DataChanged {
  const [stale, setStale] = useState(false);
  const [shownDeps, setShownDeps] = useState(deps);
  if (!sameDeps(shownDeps, deps)) {
    setShownDeps(deps);
    setStale(false);
  }

  useEffect(() => window.api.onDataChanged(() => setStale(true)), []);
  return { stale, clear: () => setStale(false) };
}
