import { useState } from 'react';
import { useReport } from './useReport';
import type { Report, ReportLoaders, ReportScope } from './useReport';
import { reportYears } from './years';
import type { DateRange, Result, YearPeriod, YearRange } from '@services';

export type WithCurrency<T> = T & { symbol: string; currency: string };

export type YearRequest = {
  period: YearPeriod;
  range: YearRange;
  latestPeriod: YearPeriod;
  partialYear: number | null;
  yearOptions: DateRange & { currency: string };
  historyOptions: YearRange & { currency: string; current_period: DateRange };
};

export type YearCall<T> = {
  load: (request: YearRequest) => Promise<Result<T>>;
  isEmpty: (data: T) => boolean;
};

export type YearCalls<T> = { [K in keyof T]: YearCall<T[K]> };

export type YearReport<T> = Report<{ [K in keyof T]: WithCurrency<T[K]> }> & {
  scopeKey: string;
  years: Pick<YearRequest, 'period' | 'range'> | null;
};

const endsBeforeDecember31 = (period: YearPeriod) => period.to < `${period.year}-12-31`;

export function mapResult<T, U>(result: Result<T>, map: (data: T) => U): Result<U> {
  return result.ok ? { ok: true, data: map(result.data) } : result;
}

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
      partialYear: endsBeforeDecember31(latestPeriod) ? latestPeriod.year : null,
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
