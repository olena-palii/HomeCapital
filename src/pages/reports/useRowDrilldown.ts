import { useEffect, useRef, useState } from 'react';
import { findScrollContainer } from './report-helpers';

const MARGIN = 16;

const afterExpandedContentIsLaidOut = (callback: () => void) =>
  requestAnimationFrame(() => requestAnimationFrame(callback));

export function scrollToExpandedRow(root: HTMLElement | null, key: string): void {
  afterExpandedContentIsLaidOut(() => {
    if (!root) return;
    const row = root.querySelector<HTMLElement>(`tr[data-row-key="${key}"]`);
    if (!row) return;
    const expanded = root.querySelector<HTMLElement>(`tr[data-expanded-key="${key}"]`);
    const endEl = (expanded?.nextElementSibling as HTMLElement | null) ?? expanded ?? row;
    const container = findScrollContainer(row);
    if (container) {
      const containerRect = container.getBoundingClientRect();
      const rowRect = row.getBoundingClientRect();
      const endRect = endEl.getBoundingClientRect();
      const topTarget = container.scrollTop + (rowRect.top - containerRect.top) - MARGIN;
      const bottomTarget = container.scrollTop + (endRect.bottom - containerRect.bottom) + MARGIN;
      if (rowRect.top < containerRect.top + MARGIN) {
        container.scrollTo({ top: Math.max(0, topTarget), behavior: 'smooth' });
      } else if (endRect.bottom > containerRect.bottom - MARGIN) {
        container.scrollTo({ top: Math.min(bottomTarget, topTarget), behavior: 'smooth' });
      }
      return;
    }
    endEl.scrollIntoView({ behavior: 'smooth', block: 'end' });
  });
}

export type RowDrilldown = {
  attach: (element: HTMLDivElement | null) => void;
  key: string | null;
  toggle: (key: string) => void;
  selectFromChart: (key: string) => void;
  close: () => void;
};

export function useRowDrilldown(scopeKey: string, isReady?: (key: string) => boolean): RowDrilldown {
  const [selection, setSelection] = useState<{ scope: string; key: string } | null>(null);
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const chartSelectionAwaitingContent = useRef<string | null>(null);

  const key = selection?.scope === scopeKey ? selection.key : null;
  const ready = key !== null && isReady !== undefined && isReady(key);

  useEffect(() => {
    if (chartSelectionAwaitingContent.current === null || chartSelectionAwaitingContent.current !== key || !ready)
      return;
    const row = chartSelectionAwaitingContent.current;
    chartSelectionAwaitingContent.current = null;
    scrollToExpandedRow(root, row);
  }, [key, ready, root]);

  return {
    attach: setRoot,
    key,
    toggle: (row) =>
      setSelection((current) =>
        current?.scope === scopeKey && current.key === row ? null : { scope: scopeKey, key: row },
      ),
    selectFromChart: (row) => {
      if (isReady) chartSelectionAwaitingContent.current = row;
      setSelection({ scope: scopeKey, key: row });
      scrollToExpandedRow(root, row);
    },
    close: () => setSelection(null),
  };
}
