import { useCallback, useEffect, useState } from 'react';
import type { SyncStatus, YearPeriod } from '@services';
import { pageTypeOf } from './menu';
import type { PageId } from './menu';
import { refreshYearSelection, switchYearSelectionType } from './years';
import type { YearSelection } from './years';

export type Selection = {
  ready: boolean;
  error: string | null;
  years: YearPeriod[];
  year: YearSelection | undefined;
  setYear: (year: YearSelection) => void;
  currencies: { code: string; symbol: string; disabled: boolean }[];
  currency: string | undefined;
  setCurrency: (code: string) => void;
  sync: SyncStatus | undefined;
  converted: boolean;
  setConverted: (converted: boolean) => void;
  reloadYears: () => void;
  reloadCurrencies: () => void;
};

export function useSelection(page: PageId): Selection {
  const [years, setYears] = useState<YearPeriod[]>([]);
  const [stored, setYear] = useState<YearSelection>();
  const [currencies, setCurrencies] = useState<Selection['currencies']>([]);
  const [currency, setCurrency] = useState<string>();
  const [converted, setConverted] = useState(false);
  const [sync, setSync] = useState<SyncStatus>();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const year =
    stored &&
    switchYearSelectionType(
      stored,
      pageTypeOf(page),
      years.map((period) => period.year),
    );
  if (year !== stored) setYear(year);

  const showCurrencies = useCallback(({ codes, symbols, status }: LoadedCurrencies) => {
    const options = defaultCurrencies(codes, symbols, status);
    setSync(status);
    setCurrencies(options);
    setCurrency((current) => chooseCurrency(current, options));
  }, []);

  const reloadCurrencies = useCallback(() => {
    loadCurrencies()
      .then(showCurrencies)
      .catch(() => {});
  }, [showCurrencies]);

  useEffect(() => {
    Promise.all([window.api.years.list(), loadCurrencies()])
      .then(([list, loaded]) => {
        showCurrencies(loaded);
        setYears(list);
        setYear({ type: 'data', year: list[list.length - 1].year });
        setReady(true);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
    return window.api.onSyncChanged(reloadCurrencies);
  }, [showCurrencies, reloadCurrencies]);

  const reloadYears = useCallback(() => {
    window.api.years.list().then(
      (list) => {
        setYears(list);
        setYear((current) =>
          current?.type === 'data'
            ? refreshYearSelection(
                current,
                list.map((period) => period.year),
              )
            : current,
        );
      },
      () => {},
    );
  }, []);

  return {
    ready,
    error,
    years,
    year,
    setYear,
    currencies,
    currency,
    setCurrency,
    sync,
    reloadCurrencies,
    reloadYears,
    converted,
    setConverted,
  };
}

type LoadedCurrencies = { codes: string[]; symbols: Record<string, string>; status: SyncStatus };

const ALL = Number.MAX_SAFE_INTEGER;

async function loadCurrencies(): Promise<LoadedCurrencies> {
  const [codes, all, status] = await Promise.all([
    window.api.currencies.defaultCodes(),
    window.api.currencies.list({ size: ALL }),
    window.api.rates.syncStatus(),
  ]);
  return { codes, symbols: Object.fromEntries(all.items.map((c) => [c.code, c.symbol])), status };
}

function defaultCurrencies(
  codes: string[],
  symbols: Record<string, string>,
  sync: SyncStatus,
): Selection['currencies'] {
  return codes.map((code) => ({
    code,
    symbol: symbols[code] ?? code,
    disabled: sync.currencies.find((c) => c.code === code)?.noRates === true,
  }));
}

function chooseCurrency(current: string | undefined, currencies: Selection['currencies']): string | undefined {
  const enabled = currencies.filter((c) => !c.disabled).map((c) => c.code);
  if (current && enabled.includes(current)) return current;
  return enabled[0] ?? currencies[0]?.code;
}
