import { useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { ChevronDown, CircleCheck, Clock, EyeOff, Plus, RotateCcw } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { LinkedRecord, LinkTable, TransactionStatus } from '@services';
import { ActionMenu, Button, Tabs, Toast, useLoadingIndicator } from '../components/base';
import type { Tab, ToastTone } from '../components/base';
import {
  ConfirmDeleteDialog,
  DataTable,
  DataToolbar,
  DetailsPanel,
  Pagination,
  PanelLoadsContext,
  TransactionStatusBadge,
  useHeldRecord,
  usePanelReveal,
} from '../components/data';
import type { Column, Detail, Selection } from '../components/data';
import { formatAmount, formatDate } from '../format/formatters';
import { ReportShownContext } from '../components/reports/report-shown';
import { classes } from '../styles/classes';
import { PageTitle } from './shared/PageTitle';
import { toggledColumns, useDataPage } from './data/useDataPage';
import type { DataScope } from './data/useDataPage';
import { usePageLinks } from './data/relations';
import { editLockedNotice, lockedRecordFields, newLockedNotice } from './data/locked';
import { todayDate } from './data/records';
import { transactionTable } from './TransactionsPage';
import { expensesConfig } from './ExpensesPage';
import { incomesConfig } from './IncomesPage';
import { taxesConfig } from './TaxesPage';
import { commissionsConfig } from './CommissionsPage';
import { dividendsConfig } from './DividendsPage';
import { transfersConfig } from './TransfersPage';
import { investmentsConfig } from './InvestmentsPage';
import { cryptoInvestmentsConfig } from './CryptoInvestmentsPage';
import { LinkedRecords } from './transactions/LinkedRecords';
import { LinkedRecordDialog } from './transactions/LinkedRecordDialog';
import type { LinkConfig } from './transactions/LinkedRecordDialog';
import { newRecordItems, recordNames } from './transactions/links';

/** A row of the table, as `transactions.list` answers it. */
type TransactionRow = Awaited<ReturnType<typeof window.api.transactions.list>>['items'][number];

const noSelection: Selection = { all: false, ids: [] };

/** The table of Transactions without the column and the filter Status, which the tabs stand for. */
const table = transactionTable(false);
type TableQuery = NonNullable<typeof table.query>;
const tableQuery = table.query as TableQuery;

/** The rows of a tab: the page shows no summary, so it asks for none. */
const listWithoutSummary: typeof table.list = (request) =>
  window.api.transactions.list({ ...(request as object), summary: false });

/** The tabs, each with its tone and icon (user-interface.md 5.22). */
const tabViews: Record<TransactionStatus, { label: string; tone: Tab<TransactionStatus>['tone']; icon: LucideIcon }> = {
  pending: { label: 'Pending', tone: 'warning', icon: Clock },
  approved: { label: 'Approved', tone: 'success', icon: CircleCheck },
  ignored: { label: 'Ignored', tone: 'neutral', icon: EyeOff },
};

/** Pending is reviewed oldest first; Approved and Ignored show what changed last first. */
const sortOf = (tab: TransactionStatus) =>
  tab === 'pending' ? { column: 'date', order: 'asc' as const } : { column: 'status_at', order: 'desc' as const };

/** What a toast says of a transaction that left its tab, and the tab it went to. */
type Moved = { message: string; tone: ToastTone; icon: LucideIcon; tab: TransactionStatus; id?: number };

const approvedToast = (id: number): Moved => ({
  message: 'Transaction approved',
  tone: 'success',
  icon: CircleCheck,
  tab: 'approved',
  id,
});
const ignoredToast = (id?: number): Moved => ({
  message: 'Transaction ignored',
  tone: 'neutral',
  icon: EyeOff,
  tab: 'ignored',
  id,
});
const restoredToast = (id?: number): Moved => ({
  message: 'Transaction restored',
  tone: 'warning',
  icon: RotateCcw,
  tab: 'pending',
  id,
});
const deletedToast = (id: number): Moved => ({
  message: 'Record deleted: transaction moved to Pending',
  tone: 'warning',
  icon: RotateCcw,
  tab: 'pending',
  id,
});

const changedToast = (id: number): Moved => ({
  message: 'Record changed: transaction moved to Pending',
  tone: 'warning',
  icon: RotateCcw,
  tab: 'pending',
  id,
});

/** The service of each table, for the records the details of a transaction list and their delete. */
const recordApis = () =>
  ({
    expenses: window.api.expenses,
    incomes: window.api.incomes,
    taxes: window.api.taxes,
    commissions: window.api.commissions,
    dividends: window.api.dividends,
    transfers: window.api.transfers,
    investments: window.api.investments,
    crypto_investments: window.api.cryptoInvestments,
  }) satisfies Record<LinkTable, unknown>;

/**
 * The config of the page of a table, whose Add makes a record of the transaction.
 * @param table - the table.
 * @param transactionId - the transaction the record is made of.
 */
function linkConfig(table: LinkTable, transactionId: number): LinkConfig {
  const linked =
    <T extends object>(api: T) =>
    () =>
      ({
        ...api,
        create: (input: Record<string, unknown>) => window.api.transactionLinks.create(transactionId, table, input),
      }) as unknown as T;
  const configs: Record<LinkTable, () => unknown> = {
    expenses: () => expensesConfig(linked(window.api.expenses)),
    incomes: () => incomesConfig(linked(window.api.incomes)),
    taxes: () => taxesConfig(linked(window.api.taxes)),
    commissions: () => commissionsConfig(linked(window.api.commissions)),
    dividends: () => dividendsConfig(linked(window.api.dividends)),
    transfers: () => transfersConfig(todayDate(), linked(window.api.transfers)),
    investments: () => investmentsConfig(linked(window.api.investments)),
    crypto_investments: () => cryptoInvestmentsConfig(linked(window.api.cryptoInvestments)),
  };
  return configs[table]() as LinkConfig;
}

/**
 * The values a new record takes from its transaction, as the fields name them: those its page names, or the side of
 * a transfer it gives.
 */
function lockedOnAdd(table: LinkTable, defaults: Record<string, unknown>, config: LinkConfig): readonly string[] {
  if (table !== 'transfers') return config.lockedOnAdd?.fields ?? lockedRecordFields;
  return 'from_account_id' in defaults
    ? ['from_account_id', 'sent_date', 'sent_currency']
    : ['to_account_id', 'received_date', 'received_currency'];
}

/** The dialog the page shows, if any. */
type Open =
  | { kind: 'new'; table: LinkTable; transactionId: number; defaults: Record<string, unknown>; config: LinkConfig }
  | { kind: 'edit'; record: LinkedRecord; transactionId: number; row: Record<string, unknown>; config: LinkConfig }
  | { kind: 'delete'; record: LinkedRecord; transactionId: number; status: TransactionStatus; currency: string }
  | null;

/**
 * The values of a transaction the details show: every value of the file it has.
 * @param columns - the columns of the table.
 * @param row - the transaction.
 */
function detailsOf(columns: Column<TransactionRow>[], row: TransactionRow): Detail[] {
  const details: Detail[] = [{ label: 'Date', value: <span className="font-numeric">{formatDate(row.date)}</span> }];
  for (const column of columns) {
    if (column.id === 'date') continue;
    if (column.detailRows) {
      for (const line of column.detailRows) {
        if ('divider' in line) continue;
        const value = line.value(row);
        if (value !== null && value !== '') details.push({ label: line.label, value });
      }
      continue;
    }
    if (column.id === 'amount') {
      details.push({
        label: 'Amount',
        value: <span className="font-numeric">{`${formatAmount(row.original_amount)} ${row.original_currency}`}</span>,
      });
      continue;
    }
    if (!column.detail) continue;
    const value = column.detail(row);
    if (value === null || value === undefined || value === '') continue;
    details.push({ label: column.detailLabel ?? column.header, value, longText: column.kind === 'longText' });
  }
  return details;
}

export type ReconciliationPageProps = {
  /** The header's year and currency. */
  scope: DataScope;
  /** Called after every write, as the year list may have changed. */
  onWrite: () => void;
};

/**
 * Statements → Reconciliation (user-interface.md 5.22): the transactions of each status in a tab, where records are
 * made of them, and they are ignored and restored.
 */
export function ReconciliationPage({ scope, onWrite }: ReconciliationPageProps) {
  const links = usePageLinks();
  const opened = links.filters?.tab as TransactionStatus | undefined;
  const [tab, setTab] = useState<TransactionStatus>(opened ?? 'pending');
  // The rows of the tab: the query of Transactions with the status of the tab.
  const query = useMemo(
    () =>
      (...args: Parameters<TableQuery>) => ({ ...tableQuery(...args), status: [tab] }),
    [tab],
  );
  // The sort the page opens with is that of the tab it opens on.
  const [startTab] = useState(tab);
  const config = useMemo(
    () => ({ ...table, list: listWithoutSummary, query, defaultSort: sortOf(startTab) }),
    [query, startTab],
  );
  const state = useDataPage(config, scope);

  // The app keeps the page left in sight until this one has its first rows, or shows its spinner.
  const answered = state.answer !== undefined || state.error;
  const opening = useLoadingIndicator(!answered);
  const onShown = useContext(ReportShownContext);
  useEffect(() => {
    if (answered || opening) onShown();
  }, [answered, opening, onShown]);

  // The count of every tab, within the filters and the search.
  // They load again only after a write, or when the filters, the search, the year, or the currency change.
  const [counts, setCounts] = useState<Record<TransactionStatus, number>>();
  const [writes, setWrites] = useState(0);
  const { filters, search } = state;
  const { year, currency, currencySymbol } = scope;
  // With original amounts, Amount and Currency show the amount as entered, as on Transactions.
  const columns = useMemo(() => toggledColumns(table.columns, scope.converted), [scope.converted]);
  useEffect(() => {
    let current = true;
    const filter = { ...tableQuery(filters, { year, currency, currencySymbol }), search };
    window.api.transactions.statusCounts(filter as never).then(
      (loaded) => current && setCounts(loaded),
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [filters, year, currency, currencySymbol, search, writes]);

  // The transaction of the details: one of the rows, or loaded by itself while it is not among them.
  const [detailsId, setDetailsId] = useState<number | null>(links.details ?? null);
  const [own, setOwn] = useState<TransactionRow | null>(null);
  // Set by an action that moved the transaction off its tab: the details show the first row of the tab once the rows
  // load again, or close when it is empty.
  const [openFirst, setOpenFirst] = useState<number | null>(null);
  // Set by Left or Right with the details open: the details show the first row of the page asked for once it loads.
  const [stepFirst, setStepFirst] = useState(false);
  // The transaction the details show in this render: the one asked for once the rows it waits for loaded, so the
  // details never pass through none on the way to it.
  let shownId = detailsId;
  if (openFirst !== null && !state.loading) {
    setOpenFirst(null);
    shownId = state.rows.find((row) => row.id !== openFirst)?.id ?? null;
    setDetailsId(shownId);
  }
  if (stepFirst && !state.loading) {
    setStepFirst(false);
    if (!state.rows.some((row) => row.id === detailsId)) {
      shownId = state.rows[0]?.id ?? null;
      setDetailsId(shownId);
    }
  }
  const listed = state.rows.find((row) => row.id === shownId);
  useEffect(() => {
    if (detailsId === null || listed) return;
    let current = true;
    void window.api.transactions
      .list({ id: [detailsId], currency: scope.currency, summary: false })
      .then((answer) => current && setOwn(answer.items[0] ?? null));
    return () => {
      current = false;
    };
  }, [detailsId, listed, scope.currency, state.answer]);
  const detailsRow = listed ?? (own?.id === shownId ? own : undefined);

  /** The page before or after, with the details of its first row; nothing past the first or the last page. */
  const stepPage = (step: -1 | 1) => {
    const next = state.page + step;
    if (next < 1 || next > Math.ceil(state.total / state.pageSize)) return;
    state.setPage(next);
    setStepFirst(true);
  };

  const [toast, setToast] = useState<(Moved & { key: number }) | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const { loads, shown, ready } = usePanelReveal(detailsRow !== undefined, detailsRow?.id);
  // The values of the details change with Linked Records: the transaction before stays until they loaded for this one.
  const panelRow = useHeldRecord(detailsRow, ready);

  /** Shows a tab with its sort, from page 1 and with nothing selected. */
  const showTab = (next: TransactionStatus, details: number | null = null) => {
    setTab(next);
    state.setSelection(noSelection);
    state.setSort(sortOf(next));
    state.setPage(1);
    setDetailsId(details);
  };

  /** After a write: the rows load again, and the header learns of it. */
  const written = () => {
    state.reload();
    setWrites((count) => count + 1);
    links.onWrite?.();
    onWrite();
  };

  /** A transaction left its tab: the rows load again, the first row left opens, and the toast says where it went. */
  const moved = (id: number | undefined, toastOf: Moved) => {
    written();
    if (id !== undefined && id === detailsId) setOpenFirst(id);
    setToast({ ...toastOf, key: Date.now() });
  };

  /** Ignores transactions; one with records is skipped. */
  const ignore = async (selection: number[] | object, one?: number) => {
    const result = await window.api.transactions.ignore(selection);
    if (!result.ok || result.data.ignored === 0) return;
    state.setSelection(noSelection);
    moved(one ?? detailsId ?? undefined, ignoredToast(result.data.ignored === 1 ? one : undefined));
  };

  /** Restores ignored transactions to Pending. */
  const restore = async (selection: number[] | object, one?: number) => {
    const result = await window.api.transactions.restore(selection);
    if (result.restored === 0) return;
    state.setSelection(noSelection);
    moved(one ?? detailsId ?? undefined, restoredToast(result.restored === 1 ? one : undefined));
  };

  /** Opens the dialog of a new record of a table, with what the transaction gives it. */
  const newRecord = async (transactionId: number, table: LinkTable) => {
    const defaults = await window.api.transactionLinks.defaults(transactionId, table);
    if (defaults.ok)
      setOpen({ kind: 'new', table, transactionId, defaults: defaults.data, config: linkConfig(table, transactionId) });
  };

  /** Opens Edit of a record of the transaction, with the record as its page lists it. */
  const editRecord = async (transactionId: number, record: LinkedRecord) => {
    const answer = await recordApis()[record.table].list({ transaction_id: [transactionId], size: 100 });
    const row = answer.items.find((item) => item.id === record.id);
    if (row)
      setOpen({
        kind: 'edit',
        record,
        transactionId,
        row: row,
        config: linkConfig(record.table, transactionId),
      });
  };

  /**
   * After a record was made, changed, or deleted: the status of its transaction says whether it left the tab.
   * @param transactionId - the transaction of the record.
   * @param change - what was done to the record: a transaction that becomes pending says which.
   */
  const recordWritten = async (transactionId: number, change: 'saved' | 'deleted' = 'saved') => {
    setOpen(null);
    const records = await window.api.transactionLinks.records(transactionId);
    const status = records.ok ? records.data.status : tab;
    if (status === tab) return written();
    const pendingToast = change === 'deleted' ? deletedToast : changedToast;
    moved(transactionId, status === 'approved' ? approvedToast(transactionId) : pendingToast(transactionId));
  };

  const selectable = tab !== 'approved';
  const selectedCount = state.selection.all ? state.total - state.selection.except.length : state.selection.ids.length;
  const tabs = (Object.keys(tabViews) as TransactionStatus[]).map((value) => ({
    value,
    label: counts ? `${tabViews[value].label} (${counts[value]})` : tabViews[value].label,
    tone: tabViews[value].tone,
    icon: tabViews[value].icon,
  }));

  let actions: ReactNode;
  if (panelRow?.status === 'pending')
    actions = (
      <>
        <ActionMenu
          items={newRecordItems(panelRow.institution_kind)}
          onSelect={(value) => void newRecord(panelRow.id, value as LinkTable)}
          trigger={
            <Button variant="primary" icon={Plus}>
              New record
              <ChevronDown className="size-4" aria-hidden />
            </Button>
          }
        />
        <Button
          variant="secondary"
          icon={EyeOff}
          disabled={panelRow.records > 0}
          onClick={() => void ignore([panelRow.id], panelRow.id)}
        >
          Ignore
        </Button>
      </>
    );
  else if (panelRow?.status === 'ignored')
    actions = (
      <Button variant="secondary" icon={RotateCcw} onClick={() => void restore([panelRow.id], panelRow.id)}>
        Restore
      </Button>
    );

  return (
    <div className="relative flex min-h-full flex-col">
      <div className="flex flex-col gap-4">
        <PageTitle title="Reconciliation" back={links.back} />
        <Tabs label="Status" align="start" value={tab} onChange={(next) => showTab(next)} tabs={tabs}>
          <div className="flex flex-col gap-4 pt-4">
            <DataToolbar
              toolbar={{
                search: state.search,
                onSearchChange: state.setSearch,
                columns: {
                  all: table.columns,
                  hidden: state.hidden,
                  onChange: state.chooseColumns,
                  defaults: { hidden: state.defaultHidden, onReset: state.showDefaultColumns },
                  withData: state.columnsWithData,
                  presets: [
                    {
                      label: 'Columns with data',
                      checked: state.columnsWithData,
                      onSelect: () => state.setColumnsWithData(!state.columnsWithData),
                    },
                  ],
                },
                filters: {
                  content: table.filters.render(state.filters, state.setFilters, { choices: state.choices, scope }),
                  changed: state.filtersChanged,
                  onReset: state.resetFilters,
                },
              }}
              selectionToolbar={
                selectable
                  ? {
                      selection: state.selection,
                      total: state.total,
                      onChange: state.setSelection,
                      actions:
                        tab === 'pending' ? (
                          <Button
                            variant="secondary"
                            toolbar
                            icon={EyeOff}
                            onClick={() => void ignore(state.selected())}
                          >
                            {`Ignore (${selectedCount})`}
                          </Button>
                        ) : (
                          <Button
                            variant="secondary"
                            toolbar
                            icon={RotateCcw}
                            onClick={() => void restore(state.selected())}
                          >
                            {`Restore (${selectedCount})`}
                          </Button>
                        ),
                    }
                  : undefined
              }
            />
            <DataTable
              label="Reconciliation"
              columns={columns}
              rows={state.rows}
              sort={state.sort}
              onSortChange={state.setSort}
              total={state.total}
              selection={selectable ? state.selection : undefined}
              onSelectionChange={selectable ? state.setSelection : undefined}
              hidden={state.hidden}
              loading={state.loading}
              error={state.error}
              onClearFilters={
                state.search !== '' || state.filtersChanged
                  ? () => {
                      state.setSearch('');
                      state.resetFilters();
                    }
                  : undefined
              }
              onRowClick={(row) => setDetailsId(row.id)}
              activeId={detailsRow?.id}
              onPageStep={stepPage}
            />
            <div className={classes(shown && 'pr-(--details-width)')}>
              <Pagination
                page={state.page}
                pageSize={state.pageSize}
                total={state.total}
                onPageChange={state.setPage}
                onPageSizeChange={state.setPageSize}
              />
            </div>
          </div>
        </Tabs>
        {detailsRow && panelRow && (
          <PanelLoadsContext value={loads}>
            <DetailsPanel
              waiting={!shown}
              title="Transaction Details"
              badge={<TransactionStatusBadge status={panelRow.status} />}
              details={detailsOf(table.columns, panelRow)}
              relations={null}
              actions={actions}
              onClose={() => setDetailsId(null)}
            >
              <LinkedRecords
                id={detailsRow.id}
                version={state.answer}
                onEdit={(record) => void editRecord(panelRow.id, record)}
                onDelete={(record, records) =>
                  setOpen({
                    kind: 'delete',
                    record,
                    transactionId: panelRow.id,
                    status: records.status,
                    currency: records.currency,
                  })
                }
              />
            </DetailsPanel>
          </PanelLoadsContext>
        )}
      </div>
      {open?.kind === 'new' && (
        <LinkedRecordDialog
          config={open.config}
          mode="add"
          title={`Add ${recordNames[open.table]}`}
          record={open.defaults}
          locked={lockedOnAdd(open.table, open.defaults, open.config)}
          notice={open.config.lockedOnAdd?.notice ?? newLockedNotice}
          onSaved={() => void recordWritten(open.transactionId)}
          onClose={() => setOpen(null)}
        />
      )}
      {open?.kind === 'edit' && (
        <LinkedRecordDialog
          config={open.config}
          mode="edit"
          title={`Edit ${recordNames[open.record.table]}`}
          record={open.row}
          locked={open.config.locked?.(open.row as { id: number }) ?? []}
          notice={open.config.lockedNotice ?? editLockedNotice}
          onSaved={() => void recordWritten(open.transactionId)}
          onClose={() => setOpen(null)}
        />
      )}
      {open?.kind === 'delete' && (
        <ConfirmDeleteDialog
          count={1}
          name={`${recordNames[open.record.table]} ${open.record.label} (${formatAmount(open.record.original_amount)} ${open.currency})`}
          onDelete={async () => {
            const result = await recordApis()[open.record.table].batchDelete([open.record.id] as never);
            if (!result.ok) return result.issues.map((issue) => issue.message).join('\n');
            await recordWritten(open.transactionId, 'deleted');
            return null;
          }}
          onClose={() => setOpen(null)}
        />
      )}
      {toast && (
        <Toast
          key={toast.key}
          tone={toast.tone}
          icon={toast.icon}
          message={toast.message}
          action={{ label: 'Open', onClick: () => showTab(toast.tab, toast.id ?? null) }}
          onClose={() => setToast(null)}
        />
      )}
    </div>
  );
}
