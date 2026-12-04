import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import type { DateRange, Result, YearPeriod } from '@services';
import type { ReportScope } from '../../../../src/pages/reports/useReport';
import { mapResult, useYearReport } from '../../../../src/pages/reports/useYearReport';
import type { YearCalls, YearReport, YearRequest } from '../../../../src/pages/reports/useYearReport';
import { installFakeApi } from '../../fake-api';

type Summary = { period: DateRange; rows: string[] };
type History = { points: number[] };
type Data = { summary: Summary; history: History };

const list: YearPeriod[] = [
  { year: 2023, from: '2023-06-01', to: '2023-12-31' },
  { year: 2024, from: '2024-01-01', to: '2024-12-31' },
  { year: 2025, from: '2025-01-01', to: '2025-11-22' },
];

const eur2025: ReportScope = { year: 2025, currency: 'EUR', currencySymbol: '€' };
const usd2025: ReportScope = { year: 2025, currency: 'USD', currencySymbol: '$' };
const eur2024: ReportScope = { year: 2024, currency: 'EUR', currencySymbol: '€' };

const ok = <T,>(data: T): Result<T> => ({ ok: true, data });
const failed: Result<never> = { ok: false, issues: [{ field: 'currency', message: 'No rate' }] };

/** A promise the test resolves when it wants the call to answer. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

/** Counts the reads of the year list. */
function installYears() {
  const calls = { list: 0 };
  installFakeApi({
    years: {
      list: () => {
        calls.list += 1;
        return Promise.resolve(list);
      },
    },
  });
  return calls;
}

/** Renders `useYearReport` with a scope the test changes. */
async function mount(scope: ReportScope, calls: YearCalls<Data>) {
  const out: { current?: YearReport<Data> } = {};
  function Probe({ scope }: { scope: ReportScope }) {
    out.current = useYearReport(scope, calls);
    return null;
  }
  const screen = await render(<Probe scope={scope} />);
  return { report: () => out.current!, update: (next: ReportScope) => screen.rerender(<Probe scope={next} />) };
}

describe('useYearReport', () => {
  it('a load asks the year list once and every answer keeps the currency it was asked in', async () => {
    const years = installYears();
    const requests: YearRequest[] = [];
    const usd = deferred<Result<Summary>>();
    const { report, update } = await mount(eur2025, {
      summary: {
        load: (request) => {
          requests.push(request);
          return request.yearOptions.currency === 'USD'
            ? usd.promise
            : Promise.resolve(ok({ period: request.period, rows: ['Bills'] }));
        },
        isEmpty: (summary) => summary.rows.length === 0,
      },
      history: {
        load: (request) => {
          requests.push(request);
          return Promise.resolve(mapResult(ok([1, 2]), (points) => ({ points })));
        },
        isEmpty: (history) => history.points.length === 0,
      },
    });

    await expect.poll(() => report().firstLoad).toBe(false);
    expect(years.list).toBe(1);
    expect(requests).toHaveLength(2);
    expect(requests[0]).toEqual({
      period: { year: 2025, from: '2025-01-01', to: '2025-11-22' },
      range: { from: 2023, to: 2025 },
      latestPeriod: { year: 2025, from: '2025-01-01', to: '2025-11-22' },
      partialYear: 2025,
      yearOptions: { from: '2025-01-01', to: '2025-11-22', currency: 'EUR' },
      historyOptions: {
        from: 2023,
        to: 2025,
        currency: 'EUR',
        current_period: { from: '2025-01-01', to: '2025-11-22' },
      },
    });
    expect(report().data.history).toEqual({ status: 'ready', data: { points: [1, 2], symbol: '€', currency: 'EUR' } });
    expect(report().scopeKey).toBe('2025-EUR');
    expect(report().years).toEqual({ period: list[2], range: { from: 2023, to: 2025 } });

    // While another currency loads, what is shown keeps the currency it was asked in.
    await update(usd2025);
    await expect.poll(() => years.list).toBe(2);
    expect(report().scopeKey).toBe('2025-USD');
    expect(report().data.summary).toMatchObject({ status: 'loading', previous: { symbol: '€', currency: 'EUR' } });
    usd.resolve(ok({ period: list[2], rows: ['Bills'] }));
    await expect
      .poll(() => report().data.summary)
      .toMatchObject({ status: 'ready', data: { symbol: '$', currency: 'USD' } });
  });

  it('what a call answered is kept also when it has nothing to show, and dropped when it fails', async () => {
    installYears();
    let answer: Result<Summary> = ok({ period: list[2], rows: [] });
    const { report } = await mount(eur2025, {
      summary: { load: () => Promise.resolve(answer), isEmpty: (summary) => summary.rows.length === 0 },
      history: { load: () => Promise.resolve(ok({ points: [1] })), isEmpty: () => false },
    });

    await expect.poll(() => report().data.summary).toEqual({ status: 'empty' });
    expect(report().answered.summary).toEqual({ period: list[2], rows: [], symbol: '€', currency: 'EUR' });

    answer = failed;
    report().refresh();
    await expect.poll(() => report().data.summary).toEqual({ status: 'error' });
    expect(report().answered.summary).toBeUndefined();
    expect(report().answered.history).toEqual({ points: [1], symbol: '€', currency: 'EUR' });
  });

  it('the period of an earlier scope is never shown for the open one', async () => {
    installYears();
    const second = deferred<Result<Summary>>();
    const { report, update } = await mount(eur2025, {
      summary: {
        load: (request) =>
          request.period.year === 2024
            ? second.promise
            : Promise.resolve(ok({ period: request.period, rows: ['Bills'] })),
        isEmpty: (summary) => summary.rows.length === 0,
      },
      history: { load: () => Promise.resolve(ok({ points: [1] })), isEmpty: () => false },
    });
    await expect.poll(() => report().answered.summary?.period).toEqual(list[2]);
    expect(report().years?.period).toEqual(list[2]);

    await update(eur2024);
    expect(report().answered.summary).toBeUndefined();
    await expect.poll(() => report().years?.period).toEqual(list[1]);

    second.resolve(failed);
    await expect.poll(() => report().data.summary).toEqual({ status: 'error' });
    expect(report().answered.summary).toBeUndefined();
  });
});
