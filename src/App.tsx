import { useState } from 'react';
import { MessageBox, Spinner, useLoadingIndicator } from './components/base';
import { Header } from './layout/Header';
import { Placeholder } from './layout/Placeholder';
import { CategoriesPage } from './pages/CategoriesPage';
import { IncomeCategoriesPage } from './pages/IncomeCategoriesPage';
import { CurrenciesPage } from './pages/CurrenciesPage';
import { DividendsPage } from './pages/DividendsPage';
import { ExpensesPage } from './pages/ExpensesPage';
import type { ExpenseInitialFilter } from './pages/ExpensesPage';
import { IncomesPage } from './pages/IncomesPage';
import { TaxesPage } from './pages/TaxesPage';
import { CommissionsPage } from './pages/CommissionsPage';
import { BalancesPage } from './pages/BalancesPage';
import { ExpensesReportPage } from './pages/ExpensesReportPage';
import { RatesPage } from './pages/RatesPage';
import { Sidebar } from './layout/Sidebar';
import { WorkingArea } from './layout/WorkingArea';
import { findMenuItem, startPage, tabOf } from './layout/menu';
import { useSelection } from './layout/useSelection';
import type { MenuTab, PageId } from './layout/menu';
import type { Selection } from './layout/useSelection';

/** The application window of user-interface.md 3.1. */
function App() {
  const [page, setPage] = useState<PageId>(startPage);
  const [tab, setTab] = useState<MenuTab>('data');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [expensesFilter, setExpensesFilter] = useState<ExpenseInitialFilter | undefined>(undefined);
  const selection = useSelection(page);
  const loading = useLoadingIndicator(!selection.ready && !selection.error);

  /** Opens a page and shows its tab, so its menu item is visible even when it was opened from outside the menu. */
  const open = (next: PageId) => {
    setExpensesFilter(undefined);
    setPage(next);
    setTab(tabOf(next));
  };

  /** Opens Data → Expenses with pre-applied filters (for example from a report drill-down). */
  const openExpenses = (filter: ExpenseInitialFilter) => {
    setExpensesFilter(filter);
    setPage('data/expenses');
    setTab(tabOf('data/expenses'));
  };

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
        <WorkingArea page={page}>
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
              <Page
                key={page}
                page={page}
                selection={selection}
                expensesFilter={expensesFilter}
                onOpenExpenses={openExpenses}
                onOpenCurrencies={() => open('data/currencies')}
              />
            )
          )}
        </WorkingArea>
      </div>
    </div>
  );
}

/**
 * The page the working area shows. `key` is the page, so leaving a page unmounts it and every value it holds (search,
 * filters, sort, selection, page) starts from its default on return (user-interface.md 4.1, State Persistence).
 */
function Page({
  page,
  selection,
  expensesFilter,
  onOpenExpenses,
  onOpenCurrencies,
}: {
  page: PageId;
  selection: Selection;
  expensesFilter?: ExpenseInitialFilter;
  onOpenExpenses: (filter: ExpenseInitialFilter) => void;
  onOpenCurrencies: () => void;
}) {
  if (page === 'data/categories') return <CategoriesPage />;
  if (page === 'data/income-categories') return <IncomeCategoriesPage />;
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
  if (page === 'data/rates' && scope) {
    return (
      <RatesPage
        scope={scope}
        defaultCodes={selection.currencies.map((c) => c.code)}
        onWrite={selection.reloadCurrencies}
      />
    );
  }
  if (page === 'data/expenses' && scope) {
    return (
      <ExpensesPage
        scope={scope}
        initialFilters={expensesFilter}
        onWrite={() => {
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
  // A report page gets the header's year and currency; the year is of the report type.
  if (page === 'reports/expenses' && selection.year?.type === 'report' && selection.currency) {
    return (
      <ExpensesReportPage
        scope={{
          year: selection.year.year,
          currency: selection.currency,
          currencySymbol: symbolOf(selection, selection.currency),
        }}
        onOpenExpenses={onOpenExpenses}
        onOpenCurrencies={onOpenCurrencies}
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
