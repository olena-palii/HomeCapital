import { useEffect, useState } from 'react';

// user-interface.md 2, Loading indicator.
/** How long a load runs before its indicator shows, by default. */
const defaultShowAfter = 300;
/** How long an indicator, once shown, stays at least. */
const showFor = 400;

export type LoadingIndicatorOptions = {
  /** Milliseconds of loading before the indicator shows; 0 shows it in the same render. 300 by default. */
  showAfter?: number;
};

/**
 * Whether the indicator of something that loads or runs should show: not for a short load, and never only for a
 * moment, so it does not flash.
 * @param loading - true while it loads or runs.
 * @param options - see `LoadingIndicatorOptions`.
 * @returns true from `showAfter` ms after loading starts, until loading ends but at least 400 ms.
 */
export function useLoadingIndicator(loading: boolean, { showAfter = defaultShowAfter }: LoadingIndicatorOptions = {}) {
  const atOnce = showAfter === 0;
  const [shown, setShown] = useState(atOnce && loading);
  // True for the first 400 ms the indicator shows.
  const [held, setHeld] = useState(atOnce && loading);

  // Without a delay the indicator shows in the render where loading starts.
  if (atOnce && loading && !shown) {
    setShown(true);
    setHeld(true);
  }

  useEffect(() => {
    if (atOnce || !loading || shown) return;
    const timer = setTimeout(() => {
      setShown(true);
      setHeld(true);
    }, showAfter);
    return () => clearTimeout(timer);
  }, [atOnce, loading, shown, showAfter]);

  useEffect(() => {
    if (!held) return;
    const timer = setTimeout(() => setHeld(false), showFor);
    return () => clearTimeout(timer);
  }, [held]);

  if (shown && !loading && !held) setShown(false);
  return shown && (loading || held);
}
