import { useEffect, useRef, useState } from 'react';
import type { ReportData } from '../../components/reports';
import { useDataChanged } from '../shared/useDataChanged';
import type { Result } from '@services';

export type ReportScope = { year: number; currency: string; currencySymbol: string };

export type ComparisonScope = { a: number; b: number; currency: string; currencySymbol: string };

export type ReportLoader<T, P = void> = {
  load: (prepared: P) => Promise<Result<T>>;
  isEmpty: (data: T) => boolean;
};

export type ReportLoaders<T, P = void> = { [K in keyof T]: ReportLoader<T[K], P> };

export type Report<T> = {
  data: { [K in keyof T]: ReportData<T[K]> };
  answered: { [K in keyof T]?: T[K] };
  stale: boolean;
  firstLoad: boolean;
  refresh: () => void;
};

type Answer<T> = { load: number; state: Exclude<ReportData<T>, { status: 'loading' }>; data?: T };

function sameDeps(a: unknown[], b: unknown[]): boolean {
  return a.length === b.length && a.every((value, index) => Object.is(value, b[index]));
}

function answerOf<T>(result: Result<T>, isEmpty: (data: T) => boolean): Omit<Answer<T>, 'load'> {
  if (!result.ok) return { state: { status: 'error' } };
  const state: Answer<T>['state'] = isEmpty(result.data) ? { status: 'empty' } : { status: 'ready', data: result.data };
  return { state, data: result.data };
}

export function useReport<T extends Record<string, unknown>, P = void>(
  deps: unknown[],
  loaders: ReportLoaders<T, P>,
  before?: () => Promise<P>,
): Report<T> {
  const latest = useRef({ loaders, before });
  const [load, setLoad] = useState({ number: 0, deps, firstLoadOfDeps: 0 });
  const [answers, setAnswers] = useState<{ [K in keyof T]?: Answer<T[K]> }>({});
  const { stale, clear } = useDataChanged(deps);
  const depsChangedThisRender = !sameDeps(load.deps, deps);
  if (depsChangedThisRender) setLoad({ number: load.number + 1, deps, firstLoadOfDeps: load.number + 1 });

  useEffect(() => {
    latest.current = { loaders, before };
  });

  useEffect(() => {
    let latestLoad = true;
    const { loaders: calls, before: step } = latest.current;
    const prepared = step?.();
    for (const key of Object.keys(calls) as (keyof T)[]) {
      const loader = calls[key];
      const show = (shown: Omit<Answer<T[keyof T]>, 'load'>) => {
        if (latestLoad) setAnswers((current) => ({ ...current, [key]: { load: load.number, ...shown } }));
      };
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
      const fadedUntilNewAnswer = answer?.state.status === 'ready' ? { previous: answer.state.data } : {};
      return [key, { status: 'loading', ...fadedUntilNewAnswer }];
    }),
  ) as Report<T>['data'];

  const answered = Object.fromEntries(
    Object.keys(loaders).flatMap((key) => {
      const answer = answers[key];
      return answer && answer.load >= load.firstLoadOfDeps && answer.data !== undefined ? [[key, answer.data]] : [];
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
