import { useEffect, useRef, useState } from 'react';
import type { ReportData } from '../../components/reports';
import { useDataChanged } from '../shared/useDataChanged';
import type { Result } from '@services';

/** The header's year and currency, as a report page gets them from `App`. */
export type ReportScope = { year: number; currency: string; currencySymbol: string };

/** The header's two years and currency, as `YearComparisonPage` gets them from `App`. */
export type ComparisonScope = { a: number; b: number; currency: string; currencySymbol: string };

/** One backend call of a report page; `P` is what the step before a load gives every call of that load. */
export type ReportLoader<T, P = void> = {
  /** The backend call, for example `() => window.api.expenseReports.summary({ ...range, currency })`. */
  load: (prepared: P) => Promise<Result<T>>;
  /** Whether the data has nothing to show: the section shows its empty state. */
  isEmpty: (data: T) => boolean;
};

/** The calls of a report page by key, `T` giving the data of each. */
export type ReportLoaders<T, P = void> = { [K in keyof T]: ReportLoader<T[K], P> };

export type Report<T> = {
  /** The state of each call, under the key of its loader. */
  data: { [K in keyof T]: ReportData<T[K]> };
  /**
   * What each call answered last for the current `deps`, also when the data has nothing to show. Without the key until
   * the call answers, and after it fails.
   */
  answered: { [K in keyof T]?: T[K] };
  /** True after rates were written in the background, until the next load. */
  stale: boolean;
  /** True until every call has answered once, so the page can wait for its whole first layout. */
  firstLoad: boolean;
  /** Loads every call again. */
  refresh: () => void;
};

/** What a call answered, and to which load. */
type Answer<T> = { load: number; state: Exclude<ReportData<T>, { status: 'loading' }>; data?: T };

/** Whether two deps lists hold the same values. */
function sameDeps(a: unknown[], b: unknown[]): boolean {
  return a.length === b.length && a.every((value, index) => Object.is(value, b[index]));
}

/** What a section shows for the answer of its call. */
function answerOf<T>(result: Result<T>, isEmpty: (data: T) => boolean): Omit<Answer<T>, 'load'> {
  if (!result.ok) return { state: { status: 'error' } };
  const state: Answer<T>['state'] = isEmpty(result.data) ? { status: 'empty' } : { status: 'ready', data: result.data };
  return { state, data: result.data };
}

/**
 * Loads the calls of a report page and keeps them current (user-interface.md 4.7).
 * @param deps - what the calls depend on, `[year, currency]`: a change loads every call again.
 * @param loaders - the calls of the page, by key.
 * @param before - a step that runs once per load, before its calls; every call of the load gets what it answers. When
 *   it fails, every call of the load fails.
 */
export function useReport<T extends Record<string, unknown>, P = void>(
  deps: unknown[],
  loaders: ReportLoaders<T, P>,
  before?: () => Promise<P>,
): Report<T> {
  const latest = useRef({ loaders, before });
  // Number of the current load; it grows when `deps` change. `since` is the first load of the current `deps`.
  const [load, setLoad] = useState({ number: 0, deps, since: 0 });
  const [answers, setAnswers] = useState<{ [K in keyof T]?: Answer<T[K]> }>({});
  // Rates written in the background change converted amounts: the page says so and keeps what it shows.
  const { stale, clear } = useDataChanged(deps);
  // Switched in the same render as `deps`, so the page never shows the old data as current.
  if (!sameDeps(load.deps, deps)) setLoad({ number: load.number + 1, deps, since: load.number + 1 });

  // The loaders of the latest render, so a load calls the backend with the current year and currency. Runs before the
  // load below.
  useEffect(() => {
    latest.current = { loaders, before };
  });

  useEffect(() => {
    // Only the answers to the latest load are shown: an earlier one that arrives later is dropped.
    let latestLoad = true;
    const { loaders: calls, before: step } = latest.current;
    // Without a step the calls start at once, as before it existed.
    const prepared = step?.();
    for (const key of Object.keys(calls) as (keyof T)[]) {
      const loader = calls[key];
      const show = (shown: Omit<Answer<T[keyof T]>, 'load'>) => {
        if (latestLoad) setAnswers((current) => ({ ...current, [key]: { load: load.number, ...shown } }));
      };
      // The main process logs why a call failed; the section only says it could not load.
      const answer = prepared ? prepared.then((value) => loader.load(value)) : loader.load(undefined as P);
      answer.then(
        (result) => show(answerOf(result, loader.isEmpty)),
        () => show({ state: { status: 'error' } }),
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

  const answered = Object.fromEntries(
    Object.keys(loaders).flatMap((key) => {
      const answer = answers[key];
      return answer && answer.load >= load.since && answer.data !== undefined ? [[key, answer.data]] : [];
    }),
  ) as Report<T>['answered'];

  return {
    data,
    answered,
    stale,
    firstLoad: Object.keys(loaders).some((key) => answers[key] === undefined),
    refresh: () => {
      setLoad((current) => ({ ...current, number: current.number + 1 }));
      clear();
    },
  };
}
