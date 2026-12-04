import { useState } from 'react';
import { useReport } from './useReport';
import type { Report, ReportLoaders, ReportScope } from './useReport';
import { reportYears } from './years';
import type { DateRange, Result, YearPeriod, YearRange } from '@services';

/** An answer with the currency it was asked in, so a section keeps its labels while another currency loads. */
export type WithCurrency<T> = T & { symbol: string; currency: string };

/** What every call of a load gets: the ranges of the selected year, read from the year list once per load. */
export type YearRequest = {
  /** The period of the selected year, narrowed to its data. */
  period: YearPeriod;
  /** The first and the last year of the list. */
  range: YearRange;
  /** The period of the last year of the list. */
  latestPeriod: YearPeriod;
  /** The last year of the list when it ends before December 31, else `null`. */
  partialYear: number | null;
  /** The options of a call about the selected year: its period and the currency. */
  yearOptions: DateRange & { currency: string };
  /** The options of a call about every year: the range, the currency, and the period of the last year. */
  historyOptions: YearRange & { currency: string; current_period: DateRange };
};

/** One backend call of a report page about a year. */
export type YearCall<T> = {
  /** The backend call, for example `(request) => window.api.expenseReports.summary(request.yearOptions)`. */
  load: (request: YearRequest) => Promise<Result<T>>;
  /** Whether the data has nothing to show: the section shows its empty state. */
  isEmpty: (data: T) => boolean;
};

/** The calls of a report page by key, `T` giving the data of each. */
export type YearCalls<T> = { [K in keyof T]: YearCall<T[K]> };

export type YearReport<T> = Report<{ [K in keyof T]: WithCurrency<T[K]> }> & {
  /** `${year}-${currency}`: the key of what belongs to the open year and currency, such as an expanded row. */
  scopeKey: string;
  /** The ranges of the open year, once the year list is read. */
  years: Pick<YearRequest, 'period' | 'range'> | null;
};

/** Gives the data of an answer another shape, for example a list its name: `(points) => ({ points })`. */
export function mapResult<T, U>(result: Result<T>, map: (data: T) => U): Result<U> {
  return result.ok ? { ok: true, data: map(result.data) } : result;
}

/**
 * Loads the calls of a report page about a year (user-interface.md 4.7): reads the year list once per load, gives every
 * call the ranges to ask for, and keeps with every answer the currency it was asked in.
 * @param scope - the header's year and currency: a change loads every call again.
 * @param calls - the calls of the page, by key.
 */
export function useYearReport<T extends Record<string, object>>(
  scope: ReportScope,
  calls: YearCalls<T>,
): YearReport<T> {
  const { year, currency, currencySymbol } = scope;
  const scopeKey = `${year}-${currency}`;
  const [years, setYears] = useState<{ scope: string; value: NonNullable<YearReport<T>['years']> } | null>(null);

  const loaders = Object.fromEntries(
    (Object.keys(calls) as (keyof T)[]).map((key) => [
      key,
      {
        load: async (request: YearRequest): Promise<Result<WithCurrency<T[typeof key]>>> =>
          mapResult(await calls[key].load(request), (data) => ({ ...data, symbol: currencySymbol, currency })),
        isEmpty: calls[key].isEmpty,
      },
    ]),
  ) as unknown as ReportLoaders<{ [K in keyof T]: WithCurrency<T[K]> }, YearRequest>;

  const report = useReport([year, currency], loaders, async (): Promise<YearRequest> => {
    const { period, range, latestPeriod } = await reportYears(year);
    setYears({ scope: scopeKey, value: { period, range } });
    const currentPeriod = { from: latestPeriod.from, to: latestPeriod.to };
    return {
      period,
      range,
      latestPeriod,
      partialYear: latestPeriod.to < `${latestPeriod.year}-12-31` ? latestPeriod.year : null,
      yearOptions: { from: period.from, to: period.to, currency },
      historyOptions: { ...range, currency, current_period: currentPeriod },
    };
  });

  return {
    ...report,
    scopeKey,
    years: years?.scope === scopeKey ? years.value : null,
  };
}
