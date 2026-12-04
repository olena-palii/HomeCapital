import { useEffect, useRef, useState } from 'react';
import { findScrollContainer } from './report-helpers';

/** Space kept between the expanded row and the edge of the scrolled area. */
const MARGIN = 16;

/**
 * Scrolls the working area so a row of a report table and what it expands to are in sight: to the row when it is above
 * the area, to the end of its expanded content when that is below. Waits two frames, so the expanded content is laid
 * out.
 * @param root - an element around the table.
 * @param key - the key of the row, as `ReportTable` writes it to `data-row-key`.
 */
export function scrollToExpandedRow(root: HTMLElement | null, key: string): void {
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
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
  });
}

export type RowDrilldown = {
  /** Goes on an element around the table, so the expanded row is found in it. */
  attach: (element: HTMLDivElement | null) => void;
  /** The key of the expanded row of the open year and currency, or `null`. */
  key: string | null;
  /** Expands the row, or collapses it when it is the expanded one. */
  toggle: (key: string) => void;
  /** Expands the row a chart selected and scrolls it into sight. */
  selectFromChart: (key: string) => void;
  close: () => void;
};

/**
 * The expanded row of a breakdown table of a report page: kept for the year and currency it was expanded in, and
 * scrolled into sight when a chart selects it.
 * @param scopeKey - `${year}-${currency}`: a row expanded for another one is not expanded here.
 * @param isReady - whether the content of an expanded row is loaded; the row a chart selected is scrolled into sight
 *   once more when it is, since the content changes the height of the row. Without it the row is scrolled to once.
 */
export function useRowDrilldown(scopeKey: string, isReady?: (key: string) => boolean): RowDrilldown {
  const [selection, setSelection] = useState<{ scope: string; key: string } | null>(null);
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  // The row a chart selected, until its content is loaded.
  const pending = useRef<string | null>(null);

  const key = selection?.scope === scopeKey ? selection.key : null;
  const ready = key !== null && isReady !== undefined && isReady(key);

  useEffect(() => {
    if (pending.current === null || pending.current !== key || !ready) return;
    const row = pending.current;
    pending.current = null;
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
      if (isReady) pending.current = row;
      setSelection({ scope: scopeKey, key: row });
      scrollToExpandedRow(root, row);
    },
    close: () => setSelection(null),
  };
}
