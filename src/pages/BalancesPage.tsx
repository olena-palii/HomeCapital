import { useContext, useEffect, useMemo, useState } from 'react';
import { CircleAlert, Download } from 'lucide-react';
import type { BalanceCheckListOptions, BalanceCheckStretch, StatementCoverage, WrittenBalanceLine } from '@services';
import { AlertDialog, Button, SearchMultiSelect, Switch, useLoadingIndicator } from '../components/base';
import {
  ConfirmDeleteDialog,
  DataTable,
  DataToolbar,
  FilterGroup,
  Pagination,
  PanelLoadsContext,
  useHeldRecord,
  usePanelLoad,
  usePanelReveal,
} from '../components/data';
import type { SaveErrors } from '../components/data';
import { ReportShownContext } from '../components/reports/report-shown';
import { formatAmount, formatDate } from '../format/formatters';
import { classes } from '../styles/classes';
import { AccountFilterGroups } from './accounts/accountFilters';
import type { AccountChoices, AccountFilter } from './accounts/accountFilters';
import { accountStatusOptions } from './accounts/accounts';
import type { AccountStatus } from './accounts/accounts';
import { AddWrittenBalanceDialog } from './balances/AddWrittenBalanceDialog';
import type { WrittenBalanceValues } from './balances/AddWrittenBalanceDialog';
import { BalanceCheckDetailsPanel } from './balances/BalanceCheckDetailsPanel';
import { checkColumns } from './balances/columns';
import type { CheckRow } from './balances/columns';
import { coverageOptions } from './balances/coverage';
import { usePageLinks } from './data/relations';
import { useDataPage } from './data/useDataPage';
import type { DataScope, ListConfig } from './data/useDataPage';
import { numberInput } from './shared/operations';
import { PageTitle } from './shared/PageTitle';
import type { PageBack } from './shared/PageTitle';

/** The filters of Balance Check. */
type CheckFilter = AccountFilter & {
  status: AccountStatus[];
  coverage: StatementCoverage[];
  with_difference: boolean;
};

/** Filters that can be pre-applied when opening the page, such as the account of a report or of related records. */
export type BalanceInitialFilter = Partial<CheckFilter>;

/** The days of the selected year. */
export type CheckPeriod = { from: string; to: string };

const noFilters: CheckFilter = {
  institution_id: [],
  account_id: [],
  status: [],
  coverage: [],
  with_difference: false,
};

/** Page size that lists every row. */
const ALL = Number.MAX_SAFE_INTEGER;

/** The number the table knows each account and currency by, the same on every load. */
const rowIds = new Map<string, number>();
function rowId(accountId: number, currency: string): number {
  const key = `${accountId} ${currency}`;
  const id = rowIds.get(key) ?? rowIds.size + 1;
  rowIds.set(key, id);
  return id;
}

/**
 * The lists of the account filters. One object for every year, so a new year loads the rows only: the accounts of
 * any year are the same.
 */
const choices = {
  accounts: () => window.api.accounts.choices(),
  // The accounts that have a row in any year.
  usedAccounts: async () =>
    (await window.api.balanceChecks.list({ size: ALL })).items.map((row) => String(row.account_id)),
};

/** How the rows of the page load, for the days of the selected year, or all of them. */
function checkConfig(
  period: CheckPeriod | undefined,
): ListConfig<CheckRow, CheckFilter, { items: CheckRow[]; total: number }, object, AccountChoices> {
  return {
    list: async (request) => {
      const { items, total } = await window.api.balanceChecks.list(request as BalanceCheckListOptions);
      return { total, items: items.map((row) => ({ ...row, id: rowId(row.account_id, row.currency) })) };
    },
    query: ({ institution_id, account_id, status, coverage, with_difference }) => ({
      period,
      institution_id: institution_id.map(Number),
      account_id: account_id.map(Number),
      status,
      coverage,
      with_difference,
    }),
    columns: checkColumns,
    filters: { defaults: noFilters },
    choices,
  };
}

/** Today's local date as `YYYY-MM-DD`. */
function today(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** The errors of a write for the dialog: each under its field, the others at the top. */
function saveErrors(issues: { field?: string; message: string }[]): SaveErrors {
  const fields: SaveErrors['fields'] = {};
  const others: string[] = [];
  for (const issue of issues) {
    if (issue.field === undefined) others.push(issue.message);
    else fields[issue.field] ??= issue.message;
  }
  return { fields, message: others.length > 0 ? others.join('\n') : null };
}

export type BalancesPageProps = {
  /** The header's year and currency. */
  scope: DataScope;
  /** The days of the selected year; none with all years. */
  period?: CheckPeriod;
  /** Called after every write, as the year list may have changed. */
  onWrite: () => void;
  /** Optional filters applied when opening the page. */
  initialFilters?: BalanceInitialFilter;
  /** Shows a back arrow before the title, to the page that deep-linked here. */
  back?: PageBack;
};

/** Statements → Balance Check (user-interface.md 5.7). */
export function BalancesPage({ scope, period, onWrite, initialFilters, back }: BalancesPageProps) {
  const from = period?.from;
  const to = period?.to;
  const config = useMemo(() => checkConfig(from && to ? { from, to } : undefined), [from, to]);
  const links = usePageLinks();
  const openedWith = initialFilters ?? links.filters;
  const state = useDataPage(config, scope, openedWith);
  const year = scope.year === 'all' ? undefined : scope.year;

  // Until the first answer or load error only the controls show, so the data appears at once.
  const answered = state.answer !== undefined || state.error;
  const opening = useLoadingIndicator(!answered);
  const onShown = useContext(ReportShownContext);
  useEffect(() => {
    if (answered || opening) onShown();
  }, [answered, opening, onShown]);

  const [detailsId, setDetailsId] = useState<number>();
  // Set by Left or Right with the panel open: the panel shows the first row of the page asked for once it loads.
  const [openFirst, setOpenFirst] = useState(false);
  let currentId = detailsId;
  const among = state.rows.some((row) => row.id === detailsId);
  if (openFirst && !state.loading) {
    setOpenFirst(false);
    if (!among) {
      currentId = state.rows[0]?.id;
      setDetailsId(currentId);
    }
  }
  // A row that left the rows shown takes its panel with it.
  else if (detailsId !== undefined && !state.loading && !among) {
    currentId = undefined;
    setDetailsId(undefined);
  }
  const detailsRow = state.rows.find((row) => row.id === currentId);
  const { loads, shown: panelShown, ready } = usePanelReveal(currentId !== undefined, currentId);
  const panelRow = useHeldRecord(detailsRow, ready);
  const { data: details } = usePanelLoad(
    currentId,
    async () => {
      if (!detailsRow) return undefined;
      const result = await window.api.balanceChecks.details(
        detailsRow.account_id,
        detailsRow.currency,
        from && to ? { from, to } : undefined,
      );
      return result.ok ? result.data : undefined;
    },
    [state.answer],
    loads,
  );

  const [adding, setAdding] = useState<CheckRow>();
  const [deleting, setDeleting] = useState<{ row: CheckRow; line: WrittenBalanceLine }>();
  const [exportFailed, setExportFailed] = useState<string>();

  /** After a write: the rows and the details load again, and the header learns of it. */
  const written = () => {
    state.reload();
    links.onWrite?.();
    onWrite();
  };

  const add = async (row: CheckRow, values: WrittenBalanceValues): Promise<SaveErrors | null> => {
    const result = await window.api.balances.create({
      account_id: row.account_id,
      original_currency: row.currency,
      date: values.date,
      original_amount: numberInput(values.original_amount),
      description: values.description,
    });
    if (!result.ok) return saveErrors(result.issues);
    setAdding(undefined);
    written();
    return null;
  };

  const remove = async (id: number): Promise<string | null> => {
    const result = await window.api.balances.batchDelete([id]);
    if (!result.ok) return result.issues.map((issue) => issue.message).join('\n');
    setDeleting(undefined);
    written();
    return null;
  };

  const shownColumns = checkColumns.filter((column) => !state.hidden.includes(column.id));

  /** Saves every matching row with the shown columns. */
  const exportCsv = async () => {
    try {
      const [header, ...rows] = await window.api.balanceChecks.export(state.matching as BalanceCheckListOptions);
      const headers = shownColumns.flatMap((column) =>
        column.id === 'account' ? ['Account Name', 'Account Number'] : [column.header],
      );
      const kept = headers.map((name) => header.indexOf(name));
      const saved = await window.api.files.saveCsv(
        `balance-check${year === undefined ? '' : `-${year}`}-${today()}.csv`,
        [header, ...rows].map((cells) => kept.map((index) => cells[index])),
      );
      if (!saved.ok) setExportFailed(saved.issues.map((issue) => issue.message).join('\n'));
    } catch (error) {
      setExportFailed(error instanceof Error ? error.message : String(error));
    }
  };

  /** Opens Statements on the imports of a covered stretch, with every year shown. */
  const openImports = (imports: BalanceCheckStretch['imports']) =>
    links.open({ page: 'data/statements', filters: { import_id: imports.map((file) => String(file.id)) } });

  const stepPage = (step: -1 | 1) => {
    const next = state.page + step;
    if (next < 1 || next > Math.ceil(state.total / state.pageSize)) return;
    state.setPage(next);
    setOpenFirst(true);
  };

  const { filters, setFilters } = state;

  return (
    <div className="flex flex-col gap-4">
      <PageTitle
        title="Balance Check"
        back={back ?? links.back}
        actions={
          <Button
            variant="secondary"
            icon={Download}
            size="wide"
            onClick={() => void exportCsv()}
            disabled={answered && (state.total === 0 || shownColumns.length === 0)}
          >
            Export CSV
          </Button>
        }
      />
      <DataToolbar
        toolbar={{
          search: state.search,
          onSearchChange: state.setSearch,
          columns: {
            all: checkColumns,
            hidden: state.hidden,
            onChange: state.chooseColumns,
            defaults: { hidden: state.defaultHidden, onReset: state.showDefaultColumns },
          },
          filters: {
            changed: state.filtersChanged,
            onReset: state.resetFilters,
            initialOpen: Boolean(openedWith && Object.keys(openedWith).length > 0),
            content: (
              <>
                <AccountFilterGroups value={filters} onChange={setFilters} choices={state.choices} />
                <FilterGroup title="Status" changed={filters.status.length > 0}>
                  <SearchMultiSelect
                    aria-label="Status"
                    value={filters.status}
                    onChange={(status) => setFilters({ ...filters, status })}
                    options={accountStatusOptions}
                    placeholder="All statuses"
                    allLabel="All statuses"
                  />
                </FilterGroup>
                <FilterGroup title="Coverage" changed={filters.coverage.length > 0}>
                  <SearchMultiSelect
                    aria-label="Coverage"
                    value={filters.coverage}
                    onChange={(coverage) => setFilters({ ...filters, coverage: coverage as StatementCoverage[] })}
                    options={coverageOptions}
                    placeholder="All coverages"
                    allLabel="All coverages"
                  />
                </FilterGroup>
                <FilterGroup title="Difference" changed={filters.with_difference}>
                  <div className="flex h-8.5 items-center">
                    <Switch
                      label="With a difference"
                      checked={filters.with_difference}
                      onChange={(with_difference) => setFilters({ ...filters, with_difference })}
                    />
                  </div>
                </FilterGroup>
              </>
            ),
          },
        }}
      />
      <div className={classes('contents', !answered && 'invisible')}>
        <DataTable
          label="Balance Check"
          columns={checkColumns}
          rows={state.rows}
          total={state.total}
          sort={state.sort}
          onSortChange={state.setSort}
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
          onRowClick={(row) => setDetailsId(row.id === currentId ? undefined : row.id)}
          activeId={detailsRow?.id}
          onPageStep={stepPage}
        />
        {/* Ends left of the open panel, as wide as the panel, so the page of rows stays in sight. */}
        <div className={classes(panelShown && 'pr-(--details-width)')}>
          <Pagination
            page={state.page}
            pageSize={state.pageSize}
            total={state.total}
            onPageChange={state.setPage}
            onPageSizeChange={state.setPageSize}
          />
        </div>
      </div>
      {detailsRow && panelRow && (
        <PanelLoadsContext value={loads}>
          <BalanceCheckDetailsPanel
            row={panelRow}
            details={details}
            year={year}
            waiting={!panelShown}
            onAddWritten={() => setAdding(detailsRow)}
            onDeleteWritten={(line) => setDeleting({ row: detailsRow, line })}
            onOpenImports={openImports}
            onClose={() => {
              setDetailsId(undefined);
              setOpenFirst(false);
            }}
          />
        </PanelLoadsContext>
      )}
      {adding && (
        <AddWrittenBalanceDialog
          row={adding}
          date={today()}
          onSave={(values) => add(adding, values)}
          onClose={() => setAdding(undefined)}
        />
      )}
      {deleting && (
        <ConfirmDeleteDialog
          count={1}
          name={`written balance of ${formatAmount(deleting.line.amount)} ${deleting.row.currency} on ${formatDate(deleting.line.date)}`}
          onDelete={() => remove(deleting.line.id)}
          onClose={() => setDeleting(undefined)}
        />
      )}
      {exportFailed !== undefined && (
        <AlertDialog
          tone="danger"
          icon={CircleAlert}
          title="Could not export"
          onClose={() => setExportFailed(undefined)}
          actions={
            <Button variant="primary" onClick={() => setExportFailed(undefined)}>
              OK
            </Button>
          }
        >
          <p className="whitespace-pre-line">{exportFailed}</p>
        </AlertDialog>
      )}
    </div>
  );
}
