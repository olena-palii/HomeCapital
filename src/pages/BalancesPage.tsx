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

type CheckFilter = AccountFilter & {
  status: AccountStatus[];
  coverage: StatementCoverage[];
  with_difference: boolean;
};

export type BalanceInitialFilter = Partial<CheckFilter>;

export type CheckPeriod = { from: string; to: string };

const noFilters: CheckFilter = {
  institution_id: [],
  account_id: [],
  status: [],
  coverage: [],
  with_difference: false,
};

const PAGE_SIZE_OF_EVERY_ROW = Number.MAX_SAFE_INTEGER;

const stableRowIdsByAccountAndCurrency = new Map<string, number>();
function rowId(accountId: number, currency: string): number {
  const key = `${accountId} ${currency}`;
  const id = stableRowIdsByAccountAndCurrency.get(key) ?? stableRowIdsByAccountAndCurrency.size + 1;
  stableRowIdsByAccountAndCurrency.set(key, id);
  return id;
}

const choicesOfEveryYear = {
  accounts: () => window.api.accounts.choices(),
  usedAccounts: async () =>
    (await window.api.balanceChecks.list({ size: PAGE_SIZE_OF_EVERY_ROW })).items.map((row) => String(row.account_id)),
};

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
    choices: choicesOfEveryYear,
  };
}

function todayLocalIsoDate(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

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
  scope: DataScope;
  period?: CheckPeriod;
  onWrite: () => void;
  initialFilters?: BalanceInitialFilter;
  back?: PageBack;
};

export function BalancesPage({ scope, period, onWrite, initialFilters, back }: BalancesPageProps) {
  const from = period?.from;
  const to = period?.to;
  const config = useMemo(() => checkConfig(from && to ? { from, to } : undefined), [from, to]);
  const links = usePageLinks();
  const openedWith = initialFilters ?? links.filters;
  const state = useDataPage(config, scope, openedWith);
  const year = scope.year === 'all' ? undefined : scope.year;

  const answered = state.answer !== undefined || state.error;
  const opening = useLoadingIndicator(!answered);
  const onShown = useContext(ReportShownContext);
  useEffect(() => {
    if (answered || opening) onShown();
  }, [answered, opening, onShown]);

  const [detailsId, setDetailsId] = useState<number>();
  const [openFirstRowOfNextPage, setOpenFirstRowOfNextPage] = useState(false);
  let currentId = detailsId;
  const amongRowsShown = state.rows.some((row) => row.id === detailsId);
  const panelRowLeftTheRowsShown = detailsId !== undefined && !state.loading && !amongRowsShown;
  if (openFirstRowOfNextPage && !state.loading) {
    setOpenFirstRowOfNextPage(false);
    if (!amongRowsShown) {
      currentId = state.rows[0]?.id;
      setDetailsId(currentId);
    }
  } else if (panelRowLeftTheRowsShown) {
    currentId = undefined;
    setDetailsId(undefined);
  }
  const detailsRow = state.rows.find((row) => row.id === currentId);
  const { loads, shown: panelShown, ready } = usePanelReveal(currentId !== undefined, currentId);
  const endsLeftOfTheOpenPanel = classes(panelShown && 'pr-(--details-width)');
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

  const exportCsv = async () => {
    try {
      const [header, ...rows] = await window.api.balanceChecks.export(state.matching as BalanceCheckListOptions);
      const headers = shownColumns.flatMap((column) =>
        column.id === 'account' ? ['Account Name', 'Account Number'] : [column.header],
      );
      const kept = headers.map((name) => header.indexOf(name));
      const saved = await window.api.files.saveCsv(
        `balance-check${year === undefined ? '' : `-${year}`}-${todayLocalIsoDate()}.csv`,
        [header, ...rows].map((cells) => kept.map((index) => cells[index])),
      );
      if (!saved.ok) setExportFailed(saved.issues.map((issue) => issue.message).join('\n'));
    } catch (error) {
      setExportFailed(error instanceof Error ? error.message : String(error));
    }
  };

  const openImports = (imports: BalanceCheckStretch['imports']) =>
    links.open({ page: 'data/statements', filters: { import_id: imports.map((file) => String(file.id)) } });

  const stepPage = (step: -1 | 1) => {
    const next = state.page + step;
    if (next < 1 || next > Math.ceil(state.total / state.pageSize)) return;
    state.setPage(next);
    setOpenFirstRowOfNextPage(true);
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
        <div className={endsLeftOfTheOpenPanel}>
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
              setOpenFirstRowOfNextPage(false);
            }}
          />
        </PanelLoadsContext>
      )}
      {adding && (
        <AddWrittenBalanceDialog
          row={adding}
          date={todayLocalIsoDate()}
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
