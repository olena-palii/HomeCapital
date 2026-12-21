import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Download, TriangleAlert } from 'lucide-react';
import { MessageBox, Spinner, Toast, useLoadingIndicator } from './components/base';
import { installLabel } from './components/settings';
import type { SettingsPage, UpdatesState } from './components/settings';
import { ReportShownContext } from './components/reports';
import { DemoBar, DemoGenerating, DemoWelcome } from './layout/DemoBar';
import { Header } from './layout/Header';
import { CategoriesPage } from './pages/CategoriesPage';
import { IncomeCategoriesPage } from './pages/IncomeCategoriesPage';
import { AccountsPage } from './pages/AccountsPage';
import { CardsPage } from './pages/CardsPage';
import { DebtsPage } from './pages/DebtsPage';
import { CryptoCurrenciesPage } from './pages/CryptoCurrenciesPage';
import { InstitutionsPage } from './pages/InstitutionsPage';
import { StocksPage } from './pages/StocksPage';
import { StockPricesPage } from './pages/StockPricesPage';
import { CurrenciesPage } from './pages/CurrenciesPage';
import { DividendsPage } from './pages/DividendsPage';
import { InvestmentsPage } from './pages/InvestmentsPage';
import { CryptoInvestmentsPage } from './pages/CryptoInvestmentsPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { IncomesPage } from './pages/IncomesPage';
import { TaxesPage } from './pages/TaxesPage';
import { CommissionsPage } from './pages/CommissionsPage';
import { BalancesPage } from './pages/BalancesPage';
import { TransactionsPage } from './pages/TransactionsPage';
import { ReconciliationPage } from './pages/ReconciliationPage';
import { StatementsPage } from './pages/StatementsPage';
import { StatementFormatsPage } from './pages/StatementFormatsPage';
import { ClassificationRulesPage } from './pages/ClassificationRulesPage';
import { TransfersPage } from './pages/TransfersPage';
import { CashFlowReportPage } from './pages/CashFlowReportPage';
import { ExpensesReportPage } from './pages/ExpensesReportPage';
import { IncomesReportPage } from './pages/IncomesReportPage';
import { TaxesFeesReportPage } from './pages/TaxesFeesReportPage';
import { InvestmentsReportPage } from './pages/InvestmentsReportPage';
import { CapitalReportPage } from './pages/CapitalReportPage';
import { DebtsReportPage } from './pages/DebtsReportPage';
import { YearComparisonPage } from './pages/YearComparisonPage';
import type { PageBack } from './pages/shared/PageTitle';
import { PageLinksContext } from './pages/data/relations';
import type { PageFilters, PageLinks } from './pages/data/relations';
import { RatesPage } from './pages/RatesPage';
import type { ReportLink, ReportView } from './pages/reports/links';
import type { ReportScope } from './pages/reports/useReport';
import { Sidebar } from './layout/Sidebar';
import { WorkingArea } from './layout/WorkingArea';
import { findMenuItem, startPage, tabOf } from './layout/menu';
import { useSelection } from './layout/useSelection';
import type { MenuTab, PageId } from './layout/menu';
import type { Selection } from './layout/useSelection';

type KeptReportId =
  | 'reports/expenses'
  | 'reports/incomes'
  | 'reports/taxes-fees'
  | 'reports/investments'
  | 'reports/capital'
  | 'reports/debts';

function isKeptReport(id: PageId): id is KeptReportId {
  return (
    id === 'reports/expenses' ||
    id === 'reports/incomes' ||
    id === 'reports/taxes-fees' ||
    id === 'reports/investments' ||
    id === 'reports/capital' ||
    id === 'reports/debts'
  );
}

type ReturnPoint = {
  report: KeptReportId;
  target: ReportLink['page'];
  scope: ReportScope;
  view: ReportView;
};

const yearPages: PageId[] = [
  'data/expenses',
  'data/incomes',
  'data/dividends',
  'data/investments',
  'data/crypto-investments',
  'data/balances',
  'data/transfers',
  'data/transactions',
  'data/reconciliation',
  'data/statements',
];

type KeptPage = {
  page: PageId;
  scrollTop: number;
  year: Selection['year'];
  filters?: Record<string, unknown>;
};

const keptHidden = 'pointer-events-none invisible fixed top-0 left-0 h-0 w-full overflow-hidden';

type Mounted = { key: string; element: ReactNode; hidden: boolean };

type Leaving = { page: PageId; mounted: Mounted[]; waitingFor: string };

const leavingAtMost = 1000;

function isReport(id: PageId): boolean {
  return isKeptReport(id) || id === 'reports/cash-flow' || id === 'comparison/years';
}

function saysShown(id: PageId): boolean {
  return isReport(id) || (id.startsWith('data/') && id !== 'data/currencies');
}

function App() {
  const [page, setPage] = useState<PageId>(startPage);
  const [tab, setTab] = useState<MenuTab>('data');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [settings, setSettings] = useState<SettingsPage | null>(null);
  const [backupFailure, setBackupFailure] = useState<{ key: number; message: string } | null>(null);
  const settingsOpen = useRef(false);
  useEffect(() => {
    settingsOpen.current = settings !== null;
  }, [settings]);
  useEffect(
    () =>
      window.api.onBackupFailed((message) => {
        if (!settingsOpen.current) setBackupFailure({ key: Date.now(), message });
      }),
    [],
  );
  const closeBackupFailure = useCallback(() => setBackupFailure(null), []);
  const [readyUpdate, setReadyUpdate] = useState<Pick<UpdatesState, 'available' | 'installs'> | null>(null);
  const toldReady = useRef(new Set<string>());
  useEffect(
    () =>
      window.api.onUpdateChanged(({ status, available, installs }) => {
        if (status !== 'ready' || available === null || toldReady.current.has(available)) return;
        toldReady.current.add(available);
        if (!settingsOpen.current) setReadyUpdate({ available, installs });
      }),
    [],
  );
  const closeReadyUpdate = useCallback(() => setReadyUpdate(null), []);
  const [pageFilters, setPageFilters] = useState<PageFilters | undefined>(undefined);
  const [returnPoint, setReturnPoint] = useState<ReturnPoint | null>(null);
  const [kept, setKept] = useState<KeptPage | null>(null);
  const [restoredScrollTop, setRestoredScrollTop] = useState(0);
  const [reportSession, setReportSession] = useState(0);
  const selection = useSelection(page);
  const loading = useLoadingIndicator(!selection.ready && !selection.error);
  const committed = useRef<{ page: PageId; mounted: Mounted[] }>({ page, mounted: [] });
  const [leaving, setLeaving] = useState<Leaving | null>(null);
  const [leavingFrom, setLeavingFrom] = useState(page);
  const awaited = useRef<string | null>(null);
  const reportShown = useCallback((key: string) => {
    if (awaited.current !== key) return;
    setLeaving((current) => (current?.waitingFor === key ? null : current));
  }, []);
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => setLeaving(null), leavingAtMost);
    return () => clearTimeout(timer);
  }, [leaving]);

  const open = (next: PageId) => {
    if (next === page && isReport(next)) return;
    setPageFilters(undefined);
    setReturnPoint(null);
    setKept(null);
    setRestoredScrollTop(0);
    if (isKeptReport(next)) {
      setReportSession((s) => s + 1);
    }
    setPage(next);
    setTab(tabOf(next));
  };

  const openReportData = (report: KeptReportId, link: ReportLink, view: ReportView) => {
    setReturnPoint(
      selection.year?.type === 'report' && selection.currency
        ? {
            report,
            target: link.page,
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
    setPageFilters({ page: link.page, filters: link.filters, details: link.details });
    setPage(link.page);
    setTab(tabOf(link.page));
  };

  const openWith = (target: PageFilters) => {
    if (target.page === page) return;
    setKept({
      page,
      scrollTop: document.querySelector('main')?.scrollTop ?? 0,
      year: selection.year,
      filters: filtersOfPage,
    });
    setReturnPoint(null);
    setRestoredScrollTop(0);
    setPageFilters(target);
    if (yearPages.includes(target.page) && !target.keepYear) selection.setYear({ type: 'data', year: 'all' });
    setPage(target.page);
    setTab(tabOf(target.page));
  };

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
      details: pageFilters?.page === page ? pageFilters.details : undefined,
      back: kept ? { label: `Back to ${findMenuItem(kept.page).title}`, onBack: () => backToKept(kept) } : undefined,
      onWrite: () => setKept(null),
    }),
    [filtersOfPage, kept, page, selection.year],
  );
  const keptLinks = useMemo<PageLinks>(() => ({ open: () => undefined, filters: kept?.filters }), [kept]);
  /* eslint-enable react-hooks/exhaustive-deps */
  const mounted = isKeptReport(page) ? [] : kept && kept.page !== page ? [kept.page, page] : [page];

  const back = (point: ReturnPoint) => {
    setPageFilters(undefined);
    setReturnPoint(null);
    setRestoredScrollTop(point.view.scrollTop);
    if (selection.years.some((period) => period.year === point.scope.year)) {
      selection.setYear({ type: 'report', year: point.scope.year });
    }
    if (selection.currencies.some((c) => c.code === point.scope.currency && !c.disabled)) {
      selection.setCurrency(point.scope.currency);
    }
    setPage(point.report);
    setTab(tabOf(point.report));
  };

  const liveReport: { id: KeptReportId; scope: ReportScope } | null =
    isKeptReport(page) && selection.year?.type === 'report' && selection.currency
      ? {
          id: page,
          scope: {
            year: selection.year.year,
            currency: selection.currency,
            currencySymbol: symbolOf(selection, selection.currency),
          },
        }
      : null;

  const keptReport =
    liveReport ??
    (returnPoint && page === returnPoint.target ? { id: returnPoint.report, scope: returnPoint.scope } : null);
  const reportHidden = keptReport !== null && page !== keptReport.id;

  const mountedNow: Mounted[] = [];
  if (keptReport) {
    mountedNow.push({
      key: `report:${keptReport.id}-${reportSession}`,
      hidden: reportHidden,
      element:
        keptReport.id === 'reports/expenses' ? (
          <ExpensesReportPage
            scope={keptReport.scope}
            onOpenData={(link, view) => openReportData('reports/expenses', link, view)}
            onOpenCurrencies={() => open('data/currencies')}
          />
        ) : keptReport.id === 'reports/incomes' ? (
          <IncomesReportPage
            scope={keptReport.scope}
            onOpenData={(link, view) => openReportData('reports/incomes', link, view)}
            onOpenCurrencies={() => open('data/currencies')}
          />
        ) : keptReport.id === 'reports/taxes-fees' ? (
          <TaxesFeesReportPage
            scope={keptReport.scope}
            onOpenData={(link, view) => openReportData('reports/taxes-fees', link, view)}
            onOpenCurrencies={() => open('data/currencies')}
          />
        ) : keptReport.id === 'reports/investments' ? (
          <InvestmentsReportPage
            scope={keptReport.scope}
            onOpenData={(link, view) => openReportData('reports/investments', link, view)}
            onOpenCurrencies={() => open('data/currencies')}
          />
        ) : keptReport.id === 'reports/debts' ? (
          <DebtsReportPage
            scope={keptReport.scope}
            onOpenData={(link, view) => openReportData('reports/debts', link, view)}
            onOpenCurrencies={() => open('data/currencies')}
          />
        ) : (
          <CapitalReportPage
            scope={keptReport.scope}
            onOpenData={(link, view) => openReportData('reports/capital', link, view)}
            onOpenCurrencies={() => open('data/currencies')}
            onOpenDebts={() => open('reports/debts')}
          />
        ),
    });
  }
  for (const id of mounted) {
    const hidden = id !== page;
    const reportBack =
      returnPoint && returnPoint.target === id && !hidden
        ? { label: `Back to ${findMenuItem(returnPoint.report).title}`, onBack: () => back(returnPoint) }
        : undefined;
    mountedNow.push({
      key: `page:${id}`,
      hidden,
      element: (
        <PageLinksContext value={hidden ? keptLinks : links}>
          <Page
            page={id}
            selection={selection}
            initialFilters={!hidden ? filtersOfPage : undefined}
            reportBack={reportBack}
            onClearReportBack={() => setReturnPoint(null)}
            onOpenCurrencies={() => open('data/currencies')}
          />
        </PageLinksContext>
      ),
    });
  }

  /* eslint-disable react-hooks/refs -- the last commit is read on a page change only */
  if (leavingFrom !== page) {
    setLeavingFrom(page);
    const before = committed.current;
    const fresh = mountedNow.find(({ key, hidden }) => !hidden && !before.mounted.some((m) => m.key === key));
    const inSight = before.mounted.filter(({ hidden }) => !hidden);
    setLeaving(
      saysShown(page) && fresh && inSight.length > 0
        ? { page: before.page, mounted: inSight, waitingFor: fresh.key }
        : null,
    );
  }
  /* eslint-enable react-hooks/refs */
  const leavingKeys = new Set(leaving?.mounted.map(({ key }) => key));
  const shown: Mounted[] = leaving
    ? [
        ...leaving.mounted,
        ...mountedNow.filter(({ key }) => !leavingKeys.has(key)).map((m) => ({ ...m, hidden: true })),
      ]
    : mountedNow;
  useLayoutEffect(() => {
    committed.current = { page: leaving?.page ?? page, mounted: shown };
    awaited.current = leaving?.waitingFor ?? null;
  });

  return (
    <div className="flex h-screen flex-col">
      <Header
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((open) => !open)}
        selection={selection}
        onOpenCurrencies={() => open('data/currencies')}
        settings={settings}
        onSettingsChange={setSettings}
      />
      <DemoBar />
      <DemoGenerating />
      <DemoWelcome />
      <div className="flex min-h-0 flex-1">
        {sidebarOpen && <Sidebar tab={tab} onTabChange={setTab} page={page} onOpen={open} />}
        <WorkingArea page={leaving?.page ?? page} initialScrollTop={restoredScrollTop}>
          {selection.error ? (
            <MessageBox kind="error" title="Could not load the app data">
              {selection.error}
            </MessageBox>
          ) : loading ? (
            <div className="flex h-full items-center justify-center">
              <Spinner />
            </div>
          ) : (
            selection.ready &&
            shown.map(({ key, element, hidden }) => (
              <div
                key={key}
                inert={hidden}
                aria-hidden={hidden || undefined}
                className={hidden ? keptHidden : 'contents'}
              >
                <ReportShown pageKey={key} onShown={reportShown}>
                  {element}
                </ReportShown>
              </div>
            ))
          )}
        </WorkingArea>
      </div>
      {readyUpdate && !settings && (
        <Toast
          icon={Download}
          message={`Version ${readyUpdate.available ?? ''} is ready`}
          action={{
            label: installLabel(readyUpdate),
            onClick: () => {
              closeReadyUpdate();
              void window.api.updates.install();
            },
          }}
          durationMs={0}
          onClose={closeReadyUpdate}
        />
      )}
      {backupFailure && !settings && (
        <Toast
          key={backupFailure.key}
          tone="warning"
          icon={TriangleAlert}
          message={`Scheduled backup failed: ${backupFailure.message}`}
          action={{ label: 'Open Settings', onClick: () => setSettings('backups') }}
          onClose={closeBackupFailure}
        />
      )}
    </div>
  );
}

function ReportShown({
  pageKey,
  onShown,
  children,
}: {
  pageKey: string;
  onShown: (key: string) => void;
  children: ReactNode;
}) {
  const shown = useCallback(() => onShown(pageKey), [pageKey, onShown]);
  return <ReportShownContext value={shown}>{children}</ReportShownContext>;
}

function Page({
  page,
  selection,
  initialFilters,
  reportBack,
  onClearReportBack,
  onOpenCurrencies,
}: {
  page: PageId;
  selection: Selection;
  initialFilters?: Record<string, unknown>;
  reportBack?: PageBack;
  onClearReportBack?: () => void;
  onOpenCurrencies?: () => void;
}) {
  if (page === 'reports/cash-flow' && selection.year?.type === 'report' && selection.currency) {
    return (
      <CashFlowReportPage
        scope={{
          year: selection.year.year,
          currency: selection.currency,
          currencySymbol: symbolOf(selection, selection.currency),
        }}
        onOpenCurrencies={onOpenCurrencies}
      />
    );
  }
  if (page === 'data/categories') return <CategoriesPage />;
  if (page === 'data/accounts') {
    const { year } = selection;
    return (
      <AccountsPage
        period={year?.type === 'data' ? selection.years.find((period) => period.year === year.year) : undefined}
      />
    );
  }
  if (page === 'data/debts') return <DebtsPage />;
  if (page === 'data/cards') return <CardsPage />;
  if (page === 'data/institutions') return <InstitutionsPage />;
  if (page === 'data/statement-formats') return <StatementFormatsPage />;
  if (page === 'data/classification-rules') return <ClassificationRulesPage />;
  if (page === 'data/stocks') return <StocksPage />;
  if (page === 'data/currencies') {
    return <CurrenciesPage sync={selection.sync} onDefaultsChanged={selection.reloadCurrencies} />;
  }
  const scope = selection.year?.type === 'data' &&
    selection.currency && {
      year: selection.year.year,
      currency: selection.currency,
      currencySymbol: symbolOf(selection, selection.currency),
      converted: selection.converted,
    };
  if (page === 'data/income-categories') {
    return <IncomeCategoriesPage scope={scope || undefined} back={reportBack} onWrite={() => onClearReportBack?.()} />;
  }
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
        initialFilters={initialFilters}
        back={reportBack}
        onWrite={() => {
          onClearReportBack?.();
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
        initialFilters={initialFilters}
        back={reportBack}
        onWrite={() => {
          onClearReportBack?.();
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
        initialFilters={initialFilters}
        back={reportBack}
        onWrite={() => {
          onClearReportBack?.();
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
        initialFilters={initialFilters}
        back={reportBack}
        onWrite={() => {
          onClearReportBack?.();
          selection.reloadYears();
          selection.reloadCurrencies();
        }}
      />
    );
  }
  if (page === 'data/crypto-investments' && scope) {
    return (
      <CryptoInvestmentsPage
        scope={scope}
        initialFilters={initialFilters}
        onWrite={() => {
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
        initialFilters={initialFilters}
        back={reportBack}
        onWrite={() => {
          onClearReportBack?.();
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
        initialFilters={initialFilters}
        back={reportBack}
        onWrite={() => {
          onClearReportBack?.();
          selection.reloadYears();
          selection.reloadCurrencies();
        }}
      />
    );
  }
  if (page === 'data/transactions' && scope) {
    return (
      <TransactionsPage
        scope={scope}
        onWrite={() => {
          selection.reloadYears();
          selection.reloadCurrencies();
        }}
      />
    );
  }
  if (page === 'data/reconciliation' && scope) {
    return (
      <ReconciliationPage
        scope={scope}
        onWrite={() => {
          selection.reloadYears();
          selection.reloadCurrencies();
        }}
      />
    );
  }
  if (page === 'data/statements' && scope) {
    return (
      <StatementsPage
        scope={scope}
        onWrite={() => {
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
        period={selection.years.find((period) => period.year === scope.year)}
        initialFilters={initialFilters}
        back={reportBack}
        onWrite={() => {
          onClearReportBack?.();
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
        initialFilters={initialFilters}
        back={reportBack}
        onWrite={() => {
          onClearReportBack?.();
          selection.reloadYears();
          selection.reloadCurrencies();
        }}
      />
    );
  }
  if (page === 'comparison/years' && selection.year?.type === 'comparison' && selection.currency) {
    return (
      <YearComparisonPage
        scope={{
          a: selection.year.a,
          b: selection.year.b,
          currency: selection.currency,
          currencySymbol: symbolOf(selection, selection.currency),
        }}
        onOpenCurrencies={() => open('data/currencies')}
      />
    );
  }
  return null;
}

function symbolOf(selection: Selection, currency: string): string {
  return selection.currencies.find((c) => c.code === currency)?.symbol ?? currency;
}

export default App;
