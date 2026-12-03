import type { ReportData } from '../../components/reports';
import { countOf } from '../../format/formatters';
import type { MonthlyDateRange } from '@services';

export const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/** Data currently shown by a section: the ready answer, or the previous one while reloading. */
export function shownOf<T>(data: ReportData<T>): T | undefined {
  return data.status === 'ready' ? data.data : data.status === 'loading' ? data.previous : undefined;
}

/** Formats the whole-month range used for monthly averages, e.g. `Jan–Oct · 10 whole months`. */
export function monthlyDivisorNote(wm: MonthlyDateRange): string {
  if (wm.months <= 0) return countOf(0, 'whole month');
  const fromIdx = Number(wm.from.slice(5, 7)) - 1;
  const toIdx = Number(wm.to.slice(5, 7)) - 1;
  const fromLabel = SHORT_MONTHS[fromIdx];
  const toLabel = SHORT_MONTHS[toIdx];
  const monthsText = countOf(wm.months, 'whole month');
  if (!fromLabel || !toLabel) return monthsText;
  return fromIdx === toIdx ? `${fromLabel} · ${monthsText}` : `${fromLabel}–${toLabel} · ${monthsText}`;
}

/** Picks the two endpoint years shown under a Trends sparkline, matching the backend's `growth_percent` comparison. */
export function sparklineEndpoints(
  points: { year: number; amount: number; partial: boolean }[],
  fallbackYear: number,
): { first: { year: number; amount: number }; latest: { year: number; amount: number } } {
  const whole = points.filter((pt) => !pt.partial);
  const firstWhole = whole.find((pt) => pt.amount > 0);
  const latestWhole = whole[whole.length - 1];
  if (firstWhole && latestWhole && firstWhole.year !== latestWhole.year) {
    return { first: firstWhole, latest: latestWhole };
  }
  const first = points.find((pt) => pt.amount > 0) ?? points[0] ?? { year: fallbackYear, amount: 0 };
  const latest = points[points.length - 1] ?? { year: fallbackYear, amount: 0 };
  return { first, latest };
}

/** Walks up from `el` to find the nearest scrollable container, falling back to `<main>`. */
export function findScrollContainer(el: HTMLElement): HTMLElement | null {
  let parent = el.parentElement;
  while (parent) {
    const overflowY = getComputedStyle(parent).overflowY;
    if ((overflowY === 'auto' || overflowY === 'scroll') && parent.scrollHeight > parent.clientHeight) {
      return parent;
    }
    parent = parent.parentElement;
  }
  return el.closest('main');
}
