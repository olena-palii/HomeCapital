import { useCallback, useEffect, useState } from 'react';
import type { SyncStatus, YearPeriod } from '@services';
import { pageTypeOf } from './menu';
import type { PageId } from './menu';
import { refreshYearSelection, switchYearSelectionType } from './years';
import type { YearSelection } from './years';

/** The year and currency shared by every page (user-interface.md 3.2, 3.4), loaded from the main process. */
export type Selection = {
  /** False until the year list, the default currencies, and the sync status have loaded once. */
  ready: boolean;
  /** Message of a failed first load; pages cannot be shown then. */
  error: string | null;
  /** Every year of the list, oldest first. */
  years: YearPeriod[];
  /** Of the type of the open page; `undefined` until the year list has loaded. */
  year: YearSelection | undefined;
  setYear: (year: YearSelection) => void;
  /**
   * Default currencies in default order, with their symbols; a currency without any rate to another default currency
   * is disabled.
   */
  currencies: { code: string; symbol: string; disabled: boolean }[];
  currency: string | undefined;
  setCurrency: (code: string) => void;
  /** Sync status of every currency; `undefined` until it has loaded. */
  sync: SyncStatus | undefined;
  /** True while converted pages show amounts in the header's currency; false shows them as entered. */
  converted: boolean;
  setConverted: (converted: boolean) => void;
  /** Loads the year list again; a selected data year no longer in it becomes the latest one. "All" stays. */
  reloadYears: () => void;
  /** Loads the default currencies and the sync status again, after the Currencies page changed the defaults. */
  reloadCurrencies: () => void;
};

/**
 * Loads the year list and the default currencies, and holds what is selected.
 * @param page - the open page: when its type changes, the year selection follows the rules of user-interface.md 3.4.
 */
export function useSelection(page: PageId): Selection {
  const [years, setYears] = useState<YearPeriod[]>([]);
  const [stored, setYear] = useState<YearSelection>();
  const [currencies, setCurrencies] = useState<Selection['currencies']>([]);
  const [currency, setCurrency] = useState<string>();
  // Kept while moving between pages, like the year and the currency. The app opens with the amounts as entered.
  const [converted, setConverted] = useState(false);
  const [sync, setSync] = useState<SyncStatus>();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Switched in the same render as the page, so the page never gets a selection of another type.
  const year =
    stored &&
    switchYearSelectionType(
      stored,
      pageTypeOf(page),
      years.map((period) => period.year),
    );
  if (year !== stored) setYear(year);

  /** Shows loaded default currencies and sync status, and keeps the selected currency usable. */
  const showCurrencies = useCallback(({ codes, symbols, status }: LoadedCurrencies) => {
    const options = defaultCurrencies(codes, symbols, status);
    setSync(status);
    setCurrencies(options);
    setCurrency((current) => chooseCurrency(current, options));
  }, []);

  // A failed reload keeps what is shown; the next change or event tries again.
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
    // A download that starts or ends changes the sync status, and may give a currency its first rates. A failed
    // reload keeps what is shown; the next event or change tries again.
    return window.api.onSyncChanged(reloadCurrencies);
  }, [showCurrencies, reloadCurrencies]);

  // After a write of a data page, which may add or remove the last records of a year. A failed reload keeps the
  // list shown; the next write tries again.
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

/** The default currencies in default order, the symbol of every currency, and the sync status. */
type LoadedCurrencies = { codes: string[]; symbols: Record<string, string>; status: SyncStatus };

/** Page size that lists every currency. */
const ALL = Number.MAX_SAFE_INTEGER;

/** Loads the default currencies, the symbols of the currencies, and the sync status. */
async function loadCurrencies(): Promise<LoadedCurrencies> {
  const [codes, all, status] = await Promise.all([
    window.api.currencies.defaultCodes(),
    window.api.currencies.list({ size: ALL }),
    window.api.rates.syncStatus(),
  ]);
  return { codes, symbols: Object.fromEntries(all.items.map((c) => [c.code, c.symbol])), status };
}

/**
 * The default currencies with their symbols and whether each is disabled.
 * @param codes - the default currencies in default order.
 * @param symbols - the symbol of every currency; a currency without one shows its code.
 * @param sync - the sync status, whose `noRates` marks a currency without rates.
 */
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

/**
 * The display currency after the default currencies are loaded (user-interface.md 3.2, Currency selector).
 * @param current - the selected currency, if any.
 * @param currencies - the default currencies with whether each is disabled.
 * @returns `current` while it is an enabled default currency; else the first enabled one; else the first one.
 */
function chooseCurrency(current: string | undefined, currencies: Selection['currencies']): string | undefined {
  const enabled = currencies.filter((c) => !c.disabled).map((c) => c.code);
  if (current && enabled.includes(current)) return current;
  return enabled[0] ?? currencies[0]?.code;
}
