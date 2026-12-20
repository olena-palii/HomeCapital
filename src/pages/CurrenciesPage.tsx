import { useState } from 'react';
import type { MouseEvent } from 'react';
import { ArrowDown, ArrowUp, CircleAlert, RefreshCw } from 'lucide-react';
import type { Api } from '@ipc/contract';
import type { CurrencyDto, CurrencySyncStatus, RateSummary, Status, SyncStatus } from '@services';
import {
  AlertDialog,
  Button,
  Dialog,
  DialogBody,
  DialogFooter,
  RowIconButton,
  Switch,
  SyncBadge,
  useLoadingIndicator,
} from '../components/base';
import { formatDate, formatNumber } from '../format/formatters';
import { classes } from '../styles/classes';
import {
  DataTable,
  DataToolbar,
  DetailsPanel,
  Pagination,
  ResyncDialog,
  useHeldRecord,
  usePanelLoad,
  usePanelReveal,
} from '../components/data';
import type { Column, Detail } from '../components/data';
import { CellContent } from '../components/data/table-cells';
import { PageTitle } from './shared/PageTitle';
import { SyncRatesButton } from './shared/SyncButtons';
import { useDataPage } from './data/useDataPage';
import type { ListConfig } from './data/useDataPage';

type CurrencyPage = Awaited<ReturnType<Api['currencies']['list']>>;

const stableListConfig: ListConfig<CurrencyDto, object, CurrencyPage> = {
  list: (request) => window.api.currencies.list(request),
};

const statusLines: Record<CurrencySyncStatus, string[]> = {
  synced: ['All rates are up to date.'],
  outdated: ['Some rates are not up to date.', 'Older rates are used for conversion.'],
  missing: ['At least one currency pair has no rates and cannot be converted.'],
};

const syncingLine = 'Syncing exchange rates...';

function CurrencyStatus({ status, syncing }: { status: CurrencySyncStatus; syncing: boolean }) {
  const turning = useLoadingIndicator(syncing, { showAfter: 0 });
  return (
    <SyncBadge state={status} syncing={turning} variant="dot" tooltip={turning ? [syncingLine] : statusLines[status]} />
  );
}

function stopRowClick(event: MouseEvent) {
  event.stopPropagation();
}

const noValue = <span className="text-text-faint">{'\u2014'}</span>;

const rateDate = (date: string | null) =>
  date === null ? noValue : <span className="font-numeric">{formatDate(date)}</span>;

type RowActions = {
  sync: SyncStatus | undefined;
  defaultCount: number | undefined;
  busy: boolean;
  dimmed: boolean;
  change: (call: () => Promise<Status>) => void;
  add: (row: CurrencyDto) => void;
};

function currencyColumns({ sync, defaultCount, busy, dimmed, change, add }: RowActions): Column<CurrencyDto>[] {
  return [
    {
      id: 'default',
      header: 'Default',
      kind: 'flag',
      render: (row) => {
        const last = row.default && defaultCount === 1;
        return (
          <span className="inline-flex" onClick={stopRowClick}>
            <Switch
              checked={row.default}
              aria-label={row.default ? 'Remove from default currencies' : 'Add to default currencies'}
              tooltip={
                last
                  ? 'At least one default currency is required'
                  : row.default
                    ? 'Remove from default currencies'
                    : 'Add to default currencies'
              }
              disabled={dimmed || last}
              onChange={(next) => {
                if (busy) return;
                if (next) add(row);
                else change(() => window.api.currencies.unfavorite(row.id));
              }}
            />
          </span>
        );
      },
    },
    {
      id: 'order',
      header: 'Order',
      kind: 'buttons',
      render: (row) =>
        row.default && (
          <div className="flex gap-1" onClick={stopRowClick}>
            <RowIconButton
              icon={ArrowUp}
              label="Move up"
              frame="bordered"
              disabled={dimmed || row.priority === 1}
              onClick={() => !busy && change(() => window.api.currencies.moveUp(row.id))}
            />
            <RowIconButton
              icon={ArrowDown}
              label="Move down"
              frame="bordered"
              disabled={dimmed || row.priority === defaultCount}
              onClick={() => !busy && change(() => window.api.currencies.moveDown(row.id))}
            />
          </div>
        ),
    },
    { id: 'code', header: 'Code', kind: 'text' },
    { id: 'name', header: 'Name', kind: 'longText' },
    { id: 'symbol', header: 'Symbol', kind: 'text' },
    {
      id: 'status',
      header: 'Status',
      kind: 'status',
      render: (row) => {
        const entry = sync?.currencies.find((item) => item.code === row.code);
        return entry?.status && <CurrencyStatus status={entry.status} syncing={entry.syncing} />;
      },
    },
  ];
}

function currencyDetails(row: CurrencyDto, sync: SyncStatus | undefined, rates: RateSummary | undefined): Detail[] {
  const entry = sync?.currencies.find((item) => item.code === row.code);
  return [
    { label: 'Code', value: row.code },
    { label: 'Name', value: row.name },
    { label: 'Symbol', value: row.symbol },
    {
      label: 'Default',
      value: (
        <span className="inline-flex items-center gap-2">
          <CellContent kind="flag" value={row.default} />
          {row.default ? 'Yes' : 'No'}
        </span>
      ),
    },
    ...(entry?.status
      ? [{ label: 'Status', value: <CurrencyStatus status={entry.status} syncing={entry.syncing} /> }]
      : []),
    { label: 'Rates', value: rates && <span className="font-numeric">{formatNumber(rates.count, 0)}</span> },
    { label: 'First Rate', value: rates && rateDate(rates.first) },
    { label: 'Last Rate', value: rates && rateDate(rates.last) },
  ];
}

export type CurrenciesPageProps = {
  sync: SyncStatus | undefined;
  onDefaultsChanged: () => void;
};

export function CurrenciesPage({ sync, onDefaultsChanged }: CurrenciesPageProps) {
  const state = useDataPage(stableListConfig);
  const defaultCount = state.answer?.defaultCount;
  const [busy, setBusy] = useState(false);
  const dimmed = useLoadingIndicator(busy);
  const [failure, setFailure] = useState<string>();
  const [adding, setAdding] = useState<CurrencyDto>();
  const [detailsId, setDetailsId] = useState<number>();
  const [openFirstRowOfNextPage, setOpenFirstRowOfNextPage] = useState(false);
  let currentId = detailsId;
  if (openFirstRowOfNextPage && !state.loading) {
    setOpenFirstRowOfNextPage(false);
    if (!state.rows.some((row) => row.id === detailsId)) {
      currentId = state.rows[0]?.id;
      setDetailsId(currentId);
    }
  }
  const detailsRow = state.rows.find((row) => row.id === currentId);
  const detailsCode = detailsRow?.code;
  const stepPage = (step: -1 | 1) => {
    const next = state.page + step;
    if (next < 1 || next > Math.ceil(state.total / state.pageSize)) return;
    state.setPage(next);
    setOpenFirstRowOfNextPage(true);
  };
  const { loads: panelLoads, shown: panelShown, ready } = usePanelReveal(currentId !== undefined, currentId);
  const endsLeftOfTheOpenPanel = classes(panelShown && 'pr-(--details-width)');
  const panelRow = useHeldRecord(detailsRow, ready);
  const { data: rates } = usePanelLoad<RateSummary | undefined>(
    currentId,
    () => (detailsCode === undefined ? Promise.resolve(undefined) : window.api.rates.summary(detailsCode)),
    [detailsCode, sync],
    panelLoads,
  );
  const [resyncing, setResyncing] = useState(false);
  const change = async (call: () => Promise<Status>) => {
    setBusy(true);
    try {
      const result = await call();
      if (!result.ok) setFailure(result.issues.map((issue) => issue.message).join('\n'));
    } catch (error) {
      setFailure(error instanceof Error ? error.message : String(error));
    }
    state.reload();
    onDefaultsChanged();
    setBusy(false);
  };
  const columns = currencyColumns({
    sync,
    defaultCount,
    busy,
    dimmed,
    change: (call) => void change(call),
    add: setAdding,
  });
  return (
    <div className="flex flex-col gap-4">
      <PageTitle title="Currencies" actions={<SyncRatesButton running={sync?.syncing === true} />} />
      <DataToolbar
        toolbar={{
          search: state.search,
          onSearchChange: state.setSearch,
          columns: { all: columns, hidden: state.hidden, onChange: state.setHidden },
        }}
      />
      <DataTable
        label="Currencies"
        columns={columns}
        rows={state.rows}
        onSortChange={() => {}}
        total={state.total}
        hidden={state.hidden}
        loading={state.loading}
        error={state.error}
        onClearFilters={state.search !== '' ? () => state.setSearch('') : undefined}
        onRowClick={(row) => setDetailsId(row.id)}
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
      {detailsRow && panelRow && (
        <DetailsPanel
          waiting={!panelShown}
          title="Currency Details"
          details={currencyDetails(panelRow, sync, rates)}
          relations={null}
          action={{ label: 'Resync', icon: RefreshCw, onClick: () => setResyncing(true) }}
          onClose={() => {
            setDetailsId(undefined);
            setOpenFirstRowOfNextPage(false);
          }}
        />
      )}
      {detailsRow && resyncing && (
        <ResyncDialog
          title="Resync Rates"
          onResync={async () => {
            const result = await window.api.rates.resync(detailsRow.code);
            if (!result.ok) return result.issues.map((issue) => issue.message).join('\n');
            setResyncing(false);
            return null;
          }}
          onClose={() => setResyncing(false)}
        >
          <p>
            All stored exchange rates of <strong>{detailsRow.code}</strong> for all years will be deleted, including
            entered and imported ones, and downloaded again. Until the download ends, some amounts may not be converted.
            This action cannot be undone.
          </p>
        </ResyncDialog>
      )}
      {adding && (
        <AddDefaultDialog
          code={adding.code}
          onAdd={async () => {
            await change(() => window.api.currencies.favorite(adding.id));
            setAdding(undefined);
            state.setSearch('');
          }}
          onClose={() => setAdding(undefined)}
        />
      )}
      {failure !== undefined && (
        <AlertDialog
          tone="danger"
          icon={CircleAlert}
          title="Could not Update Currencies"
          onClose={() => setFailure(undefined)}
          actions={
            <Button variant="primary" onClick={() => setFailure(undefined)}>
              OK
            </Button>
          }
        >
          <p className="whitespace-pre-line">{failure}</p>
        </AlertDialog>
      )}
    </div>
  );
}

function AddDefaultDialog({ code, onAdd, onClose }: { code: string; onAdd: () => Promise<void>; onClose: () => void }) {
  const [saving, setSaving] = useState(false);
  const add = async () => {
    setSaving(true);
    await onAdd();
  };
  return (
    <Dialog title="Add to Default Currencies" onClose={onClose} busy={saving}>
      <DialogBody>
        <p className="font-body text-text">
          <strong>{code}</strong> will be added to the currency selector. Its exchange rate history will be downloaded
          in the background, which can take some time. Until it finishes, some amounts may not be converted to {code}.
        </p>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button variant="primary" onClick={() => void add()} disabled={saving}>
          Add
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
