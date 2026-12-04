import { useEffect, useRef, useState } from 'react';
import type { ReportData } from '../../components/reports';
import { useDataChanged } from '../shared/useDataChanged';
import type { Result } from '@services';

/** The header's year and currency, as a report page gets them from `App`. */
export type ReportScope = { year: number; currency: string; currencySymbol: string };

/** The header's two years and currency, as `YearComparisonPage` gets them from `App`. */
export type ComparisonScope = { a: number; b: number; currency: string; currencySymbol: string };

/** One backend call of a report page. */
export type ReportLoader<T> = {
  /** The backend call, for example `() => window.api.expenseReports.summary({ ...range, currency })`. */
  load: () => Promise<Result<T>>;
  /** Whether the data has nothing to show: the section shows its empty state. */
  isEmpty: (data: T) => boolean;
};

/** The calls of a report page by key, `T` giving the data of each. */
export type ReportLoaders<T> = { [K in keyof T]: ReportLoader<T[K]> };

export type Report<T> = {
  /** The state of each call, under the key of its loader. */
  data: { [K in keyof T]: ReportData<T[K]> };
  /** True after rates were written in the background, until the next load. */
  stale: boolean;
  /** True until every call has answered once, so the page can wait for its whole first layout. */
  firstLoad: boolean;
  /** Loads every call again. */
  refresh: () => void;
};

/** What a call answered, and to which load. */
type Answer<T> = { load: number; state: Exclude<ReportData<T>, { status: 'loading' }> };

/** Whether two deps lists hold the same values. */
function sameDeps(a: unknown[], b: unknown[]): boolean {
  return a.length === b.length && a.every((value, index) => Object.is(value, b[index]));
}

/** What a section shows for the answer of its call. */
function stateOf<T>(result: Result<T>, isEmpty: (data: T) => boolean): Answer<T>['state'] {
  if (!result.ok) return { status: 'error' };
  return isEmpty(result.data) ? { status: 'empty' } : { status: 'ready', data: result.data };
}

/**
 * Loads the calls of a report page and keeps them current (user-interface.md 4.7).
 * @param deps - what the calls depend on, `[year, currency]`: a change loads every call again.
 * @param loaders - the calls of the page, by key.
 */
export function useReport<T extends Record<string, unknown>>(deps: unknown[], loaders: ReportLoaders<T>): Report<T> {
  const latest = useRef(loaders);
  // Number of the current load; it grows when `deps` change.
  const [load, setLoad] = useState({ number: 0, deps });
  const [answers, setAnswers] = useState<{ [K in keyof T]?: Answer<T[K]> }>({});
  // Rates written in the background change converted amounts: the page says so and keeps what it shows.
  const { stale, clear } = useDataChanged(deps);
  // Switched in the same render as `deps`, so the page never shows the old data as current.
  if (!sameDeps(load.deps, deps)) setLoad({ number: load.number + 1, deps });

  // The loaders of the latest render, so a load calls the backend with the current year and currency. Runs before the
  // load below.
  useEffect(() => {
    latest.current = loaders;
  });

  useEffect(() => {
    // Only the answers to the latest load are shown: an earlier one that arrives later is dropped.
    let latestLoad = true;
    for (const key of Object.keys(latest.current) as (keyof T)[]) {
      const loader = latest.current[key];
      const show = (state: Answer<T[keyof T]>['state']) => {
        if (latestLoad) setAnswers((current) => ({ ...current, [key]: { load: load.number, state } }));
      };
      // The main process logs why a call failed; the section only says it could not load.
      loader.load().then(
        (result) => show(stateOf(result, loader.isEmpty)),
        () => show({ status: 'error' }),
      );
    }
    return () => {
      latestLoad = false;
    };
  }, [load.number]);

  const data = Object.fromEntries(
    Object.keys(loaders).map((key) => {
      const answer = answers[key];
      if (answer?.load === load.number) return [key, answer.state];
      // An answer to an earlier load: shown faded until the new one arrives.
      const previous = answer?.state.status === 'ready' ? { previous: answer.state.data } : {};
      return [key, { status: 'loading', ...previous }];
    }),
  ) as Report<T>['data'];

  return {
    data,
    stale,
    firstLoad: Object.keys(loaders).some((key) => answers[key] === undefined),
    refresh: () => {
      setLoad((current) => ({ ...current, number: current.number + 1 }));
      clear();
    },
  };
}
