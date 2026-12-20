import { useEffect, useState } from 'react';

const DEFAULT_SHOW_AFTER_MS = 300;
const MIN_VISIBLE_MS = 400;

export type LoadingIndicatorOptions = {
  showAfter?: number;
};

export function useLoadingIndicator(
  loading: boolean,
  { showAfter = DEFAULT_SHOW_AFTER_MS }: LoadingIndicatorOptions = {},
) {
  const atOnce = showAfter === 0;
  const [shown, setShown] = useState(atOnce && loading);
  const [withinMinVisible, setWithinMinVisible] = useState(atOnce && loading);

  const noDelayShowsInSameRender = atOnce && loading && !shown;
  if (noDelayShowsInSameRender) {
    setShown(true);
    setWithinMinVisible(true);
  }

  useEffect(() => {
    if (atOnce || !loading || shown) return;
    const timer = setTimeout(() => {
      setShown(true);
      setWithinMinVisible(true);
    }, showAfter);
    return () => clearTimeout(timer);
  }, [atOnce, loading, shown, showAfter]);

  useEffect(() => {
    if (!withinMinVisible) return;
    const timer = setTimeout(() => setWithinMinVisible(false), MIN_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [withinMinVisible]);

  if (shown && !loading && !withinMinVisible) setShown(false);
  return shown && (loading || withinMinVisible);
}
