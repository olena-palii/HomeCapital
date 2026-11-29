import { useMemo, useState } from 'react';
import { MessageBox, Spinner, useLoadingIndicator } from './components/base';
import { Header } from './layout/Header';
import { Placeholder } from './layout/Placeholder';
import { CategoriesPage } from './pages/CategoriesPage';
import { IncomeCategoriesPage } from './pages/IncomeCategoriesPage';
import { AccountsPage } from './pages/AccountsPage';
import { CryptoCurrenciesPage } from './pages/CryptoCurrenciesPage';
import { InstitutionsPage } from './pages/InstitutionsPage';
import { StocksPage } from './pages/StocksPage';
import { StockPricesPage } from './pages/StockPricesPage';
import { CurrenciesPage } from './pages/CurrenciesPage';
import { DividendsPage } from './pages/DividendsPage';
import { InvestmentsPage } from './pages/InvestmentsPage';
import { ExpensesPage } from './pages/ExpensesPage';
import type { ExpenseInitialFilter } from './pages/ExpensesPage';
import { IncomesPage } from './pages/IncomesPage';
import { TaxesPage } from './pages/TaxesPage';
import { CommissionsPage } from './pages/CommissionsPage';
import { BalancesPage } from './pages/BalancesPage';
import { TransfersPage } from './pages/TransfersPage';
import { ExpensesReportPage } from './pages/ExpensesReportPage';
import type { ExpensesReportView } from './pages/ExpensesReportPage';
import type { PageBack } from './pages/shared/PageTitle';
import { PageLinksContext } from './pages/data/relations';
import type { PageFilters, PageLinks } from './pages/data/relations';
import { RatesPage } from './pages/RatesPage';
import type { ReportScope } from './pages/reports/useReport';
import { Sidebar } from './layout/Sidebar';
import { WorkingArea } from './layout/WorkingArea';
import { findMenuItem, startPage, tabOf } from './layout/menu';
import { useSelection } from './layout/useSelection';
import type { MenuTab, PageId } from './layout/menu';
import type { Selection } from './layout/useSelection';

/**
 * The report a deep-link left, kept mounted in memory while the user is on Data → Expenses so Back returns to the exact
 * same DOM instance and scroll position (user-interface.md 6.1).
 */
type ReturnPoint = { scope: ReportScope; view: ExpensesReportView };

/** The pages that list the records of the header's year. */
const yearPages: PageId[] = [
  'data/expenses',
  'data/incomes',
  'data/dividends',
  'data/investments',
  'data/balances',
  'data/transfers',
];

/**
 * The page a relation link left, kept mounted in memory while the page it opened shows a Back button, so Back returns
 * to the same DOM instance: its filters, its details panel, and its scroll position (user-interface.md 4.1).
 */
type KeptPage = {
  page: PageId;
  scrollTop: number;
  /** The year of the header when the link was clicked. */
  year: Selection['year'];
  /** The filters the kept page itself was opened with. */
  filters?: Record<string, unknown>;
};

/** How a page kept in memory is taken out of sight and reach without unmounting it. */
const keptHidden = 'pointer-events-none invisible fixed top-0 left-0 h-0 w-full overflow-hidden';

/** The application window of user-interface.md 3.1. */
function App() {
  const [page, setPage] = useState<PageId>(startPage);
  const [tab, setTab] = useState<MenuTab>('data');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  // The filters a page was opened with, by a link of the Expenses report or of a details panel; none from the menu.
  const [pageFilters, setPageFilters] = useState<PageFilters | undefined>(undefined);
  // Set while Data → Expenses shows a deep-link of the report; any other navigation or write forgets it.
  const [returnPoint, setReturnPoint] = useState<ReturnPoint | null>(null);
  // Set while a page opened by a relation link shows its Back button; any other navigation or a write forgets it,
  // which unmounts the kept page.
  const [kept, setKept] = useState<KeptPage | null>(null);
  // Restored scroll offset for WorkingArea when coming back to a kept-alive page.
  const [restoredScrollTop, setRestoredScrollTop] = useState(0);
  // Incremented when the report is opened freshly from the menu, so a previously kept-alive instance is not reused.
  const [reportSession, setReportSession] = useState(0);
  const selection = useSelection(page);
  const loading = useLoadingIndicator(!selection.ready && !selection.error);

  /** Opens a page and shows its tab, so its menu item is visible even when it was opened from outside the menu. */
  const open = (next: PageId) => {
    setPageFilters(undefined);
    setReturnPoint(null);
    setKept(null);
    setRestoredScrollTop(0);
    if (next === 'reports/expenses') {
      setReportSession((s) => s + 1);
    }
    setPage(next);
    setTab(tabOf(next));
  };

  /** Opens Data → Expenses with pre-applied filters from the Expenses report, keeping the report alive in memory. */
  const openExpenses = (filter: ExpenseInitialFilter, view: ExpensesReportView) => {
    setReturnPoint(
      selection.year?.type === 'report' && selection.currency
        ? {
            scope: {
              year: selection.year.year,
              currency: selection.currency,
              currencySymbol: symbolOf(selection, selection.currency),
            },
            view,
          }
        : null,
    );
    setKept(null);
    setRestoredScrollTop(0);
    setPageFilters({ page: 'data/expenses', filters: filter });
    setPage('data/expenses');
    setTab(tabOf('data/expenses'));
  };

  /**
   * Opens a page with filters applied, from a relation of a details panel. A page that follows the year shows every
   * year, so it lists every related record.
   */
  const openWith = (target: PageFilters) => {
    if (target.page === page) return;
    // Only the page the link is on is kept: a page it was opened from itself is let go.
    setKept({
      page,
      scrollTop: document.querySelector('main')?.scrollTop ?? 0,
      year: selection.year,
      filters: filtersOfPage,
    });
    setReturnPoint(null);
    setRestoredScrollTop(0);
    setPageFilters(target);
    if (yearPages.includes(target.page)) selection.setYear({ type: 'data', year: 'all' });
    setPage(target.page);
    setTab(tabOf(target.page));
  };

  /** Goes back to the kept page as the link left it, with the year the header had then. */
  const backToKept = (point: KeptPage) => {
    setKept(null);
    setPageFilters(point.filters && { page: point.page, filters: point.filters });
    setRestoredScrollTop(point.scrollTop);
    if (point.year?.type === 'data') selection.setYear(point.year);
    setPage(point.page);
    setTab(tabOf(point.page));
  };
  const filtersOfPage = pageFilters?.page === page ? pageFilters.filters : undefined;
  /* eslint-disable react-hooks/exhaustive-deps -- the functions only set state */
  const links = useMemo<PageLinks>(
    () => ({
      open: openWith,
      filters: filtersOfPage,
      back: kept ? { label: `Back to ${findMenuItem(kept.page).title}`, onBack: () => backToKept(kept) } : undefined,
      onWrite: () => setKept(null),
    }),
    [filtersOfPage, kept, page, selection.year],
  );
  // What the kept page sees: the filters it was opened with, and links that lead nowhere while it is out of sight.
  const keptLinks = useMemo<PageLinks>(() => ({ open: () => undefined, filters: kept?.filters }), [kept]);
  /* eslint-enable react-hooks/exhaustive-deps */
  // The kept page stays mounted beside the open one, each under its own key.
  const mounted = page === 'reports/expenses' ? [] : kept && kept.page !== page ? [kept.page, page] : [page];

  /** Goes back to the kept-alive report at the exact scroll position where the deep-link was clicked. */
  const back = (point: ReturnPoint) => {
    setPageFilters(undefined);
    setReturnPoint(null);
    setRestoredScrollTop(point.view.scrollTop);
    // Set with the page, so the year is of the report type in the first render of the report.
    if (selection.years.some((period) => period.year === point.scope.year)) {
      selection.setYear({ type: 'report', year: point.scope.year });
    }
    if (selection.currencies.some((c) => c.code === point.scope.currency && !c.disabled)) {
      selection.setCurrency(point.scope.currency);
    }
    setPage('reports/expenses');
    setTab(tabOf('reports/expenses'));
  };

  const liveReportScope: ReportScope | null =
    page === 'reports/expenses' && selection.year?.type === 'report' && selection.currency
      ? {
          year: selection.year.year,
          currency: selection.currency,
          currencySymbol: symbolOf(selection, selection.currency),
        }
      : null;

  // The report stays mounted either while it is the active page or while Data → Expenses holds a Back link to it.
  const keptReportScope = liveReportScope ?? (page === 'data/expenses' && returnPoint ? returnPoint.scope : null);
  const reportHidden = page !== 'reports/expenses';

  return (
    <div className="flex h-screen flex-col">
      <Header
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((open) => !open)}
        selection={selection}
        onOpenCurrencies={() => open('data/currencies')}
      />
      <div className="flex min-h-0 flex-1">
        {sidebarOpen && <Sidebar tab={tab} onTabChange={setTab} page={page} onOpen={open} />}
        <WorkingArea page={page} initialScrollTop={restoredScrollTop}>
          {/* A spinner once shown stays its minimum time, even when the data is ready by then. */}
          {selection.error ? (
            <MessageBox kind="error" title="Could not load the app data">
              {selection.error}
            </MessageBox>
          ) : loading ? (
            <div className="flex h-full items-center justify-center">
              <Spinner />
            </div>
          ) : (
            selection.ready && (
              <>
                {keptReportScope && (
                  <div
                    key={`reports/expenses-${reportSession}`}
                    inert={reportHidden}
                    aria-hidden={reportHidden || undefined}
                    className={reportHidden ? keptHidden : 'contents'}
                  >
                    <ExpensesReportPage
                      scope={keptReportScope}
                      onOpenExpenses={openExpenses}
                      onOpenCurrencies={() => open('data/currencies')}
                    />
                  </div>
                )}
                {mounted.map((id) => {
                  const hidden = id !== page;
                  return (
                    <div
                      key={id}
                      inert={hidden}
                      aria-hidden={hidden || undefined}
                      className={hidden ? keptHidden : 'contents'}
                    >
                      <PageLinksContext value={hidden ? keptLinks : links}>
                        <Page
                          page={id}
                          selection={selection}
                          expensesFilter={id === 'data/expenses' && !hidden ? filtersOfPage : undefined}
                          expensesBack={
                            returnPoint && !hidden
                              ? { label: 'Back to Expenses Report', onBack: () => back(returnPoint) }
                              : undefined
                          }
                          onClearExpensesBack={() => setReturnPoint(null)}
                        />
                      </PageLinksContext>
                    </div>
                  );
                })}
              </>
            )
          )}
        </WorkingArea>
      </div>
    </div>
  );
}

/**
 * The page the working area shows (other than `reports/expenses`, which is rendered above so it can stay mounted across
 * a one-step deep-link to `data/expenses`). `key` is the page, so leaving a page unmounts it and every value it holds
 * (search, filters, sort, selection, page) starts from its default on return (user-interface.md 4.1, State Persistence).
 */
function Page({
  page,
  selection,
  expensesFilter,
  expensesBack,
  onClearExpensesBack,
}: {
  page: PageId;
  selection: Selection;
  expensesFilter?: ExpenseInitialFilter;
  expensesBack?: PageBack;
  onClearExpensesBack?: () => void;
}) {
  if (page === 'data/categories') return <CategoriesPage />;
  if (page === 'data/accounts') return <AccountsPage />;
  if (page === 'data/institutions') return <InstitutionsPage />;
  if (page === 'data/stocks') return <StocksPage />;
  if (page === 'data/currencies') {
    return <CurrenciesPage sync={selection.sync} onDefaultsChanged={selection.reloadCurrencies} />;
  }
  // A data page gets the header's year and currency; `useSelection` has switched the year to the page's type.
  const scope = selection.year?.type === 'data' &&
    selection.currency && {
      year: selection.year.year,
      currency: selection.currency,
      currencySymbol: symbolOf(selection, selection.currency),
      converted: selection.converted,
    };
  // Income categories show the tax rates of the header's year; without a year yet, the latest ones.
  if (page === 'data/income-categories') return <IncomeCategoriesPage scope={scope || undefined} />;
  // The quantities of the crypto currencies are of the end of the header's year.
  if (page === 'data/crypto-currencies') return <CryptoCurrenciesPage scope={scope || undefined} />;
  if (page === 'data/stock-prices' && scope) return <StockPricesPage scope={scope} />;
  if (page === 'data/rates' && scope) {
    return (
      <RatesPage
        scope={scope}
        defaultCodes={selection.currencies.map((c) => c.code)}
        onWrite={selection.reloadCurrencies}
        syncing={selection.sync?.syncing === true}
      />
    );
  }
  if (page === 'data/expenses' && scope) {
    return (
      <ExpensesPage
        scope={scope}
        initialFilters={expensesFilter}
        back={expensesBack}
        onWrite={() => {
          // A write changes the expenses the report was built from, so the kept-alive report and Back button are dropped.
          onClearExpensesBack?.();
          // A write may add or remove the last records of a year, or of a currency with a sync status.
          selection.reloadYears();
          selection.reloadCurrencies();
        }}
      />
    );
  }
  if (page === 'data/incomes' && scope) {
    return (
      <IncomesPage
        scope={scope}
        onWrite={() => {
          // A write may add or remove the last records of a year, or of a currency with a sync status.
          selection.reloadYears();
          selection.reloadCurrencies();
        }}
      />
    );
  }
  if (page === 'data/dividends' && scope) {
    return (
      <DividendsPage
        scope={scope}
        onWrite={() => {
          // A write may add or remove the last records of a year, or of a currency with a sync status.
          selection.reloadYears();
          selection.reloadCurrencies();
        }}
      />
    );
  }
  if (page === 'data/investments' && scope) {
    return (
      <InvestmentsPage
        scope={scope}
        onWrite={() => {
          // A write may add or remove the last records of a year, or of a currency with a sync status.
          selection.reloadYears();
          selection.reloadCurrencies();
        }}
      />
    );
  }
  if (page === 'data/taxes' && scope) {
    return (
      <TaxesPage
        scope={scope}
        onWrite={() => {
          // A write may add or remove the last records of a year, or of a currency with a sync status.
          selection.reloadYears();
          selection.reloadCurrencies();
        }}
      />
    );
  }
  if (page === 'data/commissions' && scope) {
    return (
      <CommissionsPage
        scope={scope}
        onWrite={() => {
          // A write may add or remove the last records of a year, or of a currency with a sync status.
          selection.reloadYears();
          selection.reloadCurrencies();
        }}
      />
    );
  }
  if (page === 'data/balances' && scope) {
    return (
      <BalancesPage
        scope={scope}
        onWrite={() => {
          // A write may add or remove the last records of a year, or of a currency with a sync status.
          selection.reloadYears();
          selection.reloadCurrencies();
        }}
      />
    );
  }
  if (page === 'data/transfers' && scope) {
    return (
      <TransfersPage
        scope={scope}
        onWrite={() => {
          // A write may add or remove the last records of a year, or of a currency with a sync status.
          selection.reloadYears();
          selection.reloadCurrencies();
        }}
      />
    );
  }
  return <Placeholder title={findMenuItem(page).title} />;
}

/**
 * The symbol of a default currency, for amounts shown in it.
 * @param selection - the selection, whose default currencies carry their symbols.
 * @param currency - the currency; a currency without a symbol shows its code.
 */
function symbolOf(selection: Selection, currency: string): string {
  return selection.currencies.find((c) => c.code === currency)?.symbol ?? currency;
}

export default App;
