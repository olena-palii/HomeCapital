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

/** What `currencies.list` returns: the rows of the page and the number of default currencies. */
type CurrencyPage = Awaited<ReturnType<Api['currencies']['list']>>;

/** How the rows load; one object for the page's life, so the hook does not load again on every render. */
const listConfig: ListConfig<CurrencyDto, object, CurrencyPage> = {
  // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
  list: (request) => window.api.currencies.list(request),
};

/** The tooltip lines of each status (user-interface.md 5.3, Sync Status of a Currency). */
const statusLines: Record<CurrencySyncStatus, string[]> = {
  synced: ['All rates are up to date.'],
  outdated: ['Some rates are not up to date.', 'Older rates are used for conversion.'],
  missing: ['At least one currency pair has no rates and cannot be converted.'],
};

/** The tooltip while rates of the currency are being downloaded. */
const syncingLine = 'Syncing exchange rates...';

/**
 * The sync status of one currency in its row; its own component, so each row has its own least turning time.
 */
function CurrencyStatus({ status, syncing }: { status: CurrencySyncStatus; syncing: boolean }) {
  // Turns at least 400 ms, so a short sync is still seen (user-interface.md 2, Loading indicator).
  const turning = useLoadingIndicator(syncing, { showAfter: 0 });
  return (
    <SyncBadge state={status} syncing={turning} variant="dot" tooltip={turning ? [syncingLine] : statusLines[status]} />
  );
}

/** A click on the switch or the order buttons of a row is not one on the row. */
function stopRowClick(event: MouseEvent) {
  event.stopPropagation();
}

/** An empty value in the details panel. */
const noValue = <span className="text-text-faint">{'\u2014'}</span>;

/** A date of the details panel, in the font the tables write dates in; the empty value without one. */
const rateDate = (date: string | null) =>
  date === null ? noValue : <span className="font-numeric">{formatDate(date)}</span>;

/** What the columns of the table need from the page: the sync status, and the bookmark and order buttons. */
type RowActions = {
  /** Sync status of every currency; `undefined` until it is known. */
  sync: SyncStatus | undefined;
  /** The number of default currencies, or `undefined` before the first answer. */
  defaultCount: number | undefined;
  /** True while a change runs: a click on a bookmark or order button does nothing. */
  busy: boolean;
  /** True once a change has run 300 ms: every bookmark and order button is disabled, so a quick one does not blink. */
  dimmed: boolean;
  /** Runs a change of the defaults: the call to the backend for the row. */
  change: (call: () => Promise<Status>) => void;
  /** Opens Add to Default Currencies for the row. */
  add: (row: CurrencyDto) => void;
};

/** The columns of the table (user-interface.md 5.3, Currency Table). */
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
    // Long text keeps the width of 30 characters, so the column does not jump between searches and pages.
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

/** The values of Currency Details (user-interface.md 5.3, Currency Details). */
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
    // Empty until the first answer, so the names keep their places.
    { label: 'Rates', value: rates && <span className="font-numeric">{formatNumber(rates.count, 0)}</span> },
    { label: 'First Rate', value: rates && rateDate(rates.first) },
    { label: 'Last Rate', value: rates && rateDate(rates.last) },
  ];
}

export type CurrenciesPageProps = {
  /** Sync status of every currency from the header's selection; `undefined` until it is known. */
  sync: SyncStatus | undefined;
  /** Called after the default currencies or their order changed, so the header list follows. */
  onDefaultsChanged: () => void;
};

/** Data → Currencies (user-interface.md 5.3). */
export function CurrenciesPage({ sync, onDefaultsChanged }: CurrenciesPageProps) {
  const state = useDataPage(listConfig);
  const defaultCount = state.answer?.defaultCount;
  const [busy, setBusy] = useState(false);
  const dimmed = useLoadingIndicator(busy);
  /** The message of a change the backend refused or that failed. */
  const [failure, setFailure] = useState<string>();
  /** The currency of the open Add to Default Currencies dialog. */
  const [adding, setAdding] = useState<CurrencyDto>();
  /** The row of the details panel, while it is among the rows shown. */
  const [detailsId, setDetailsId] = useState<number>();
  // Set by Left or Right with the panel open: the panel shows the first currency of the page asked for once it loads.
  const [openFirst, setOpenFirst] = useState(false);
  // The currency of the panel in this render: the one it moves to once the rows it waits for loaded, so the panel
  // never passes through none on the way to it.
  let currentId = detailsId;
  if (openFirst && !state.loading) {
    setOpenFirst(false);
    if (!state.rows.some((row) => row.id === detailsId)) {
      currentId = state.rows[0]?.id;
      setDetailsId(currentId);
    }
  }
  const detailsRow = state.rows.find((row) => row.id === currentId);
  const detailsCode = detailsRow?.code;
  /** The page before or after, with the details of its first currency; nothing past the first or the last page. */
  const stepPage = (step: -1 | 1) => {
    const next = state.page + step;
    if (next < 1 || next > Math.ceil(state.total / state.pageSize)) return;
    state.setPage(next);
    setOpenFirst(true);
  };
  // The stored rates of the currency of the panel, loaded when it opens and whenever the sync status changes; the panel
  // opens with them and keeps those of the currency before until they load. A failed load leaves the values empty; the
  // next change of the sync status asks again.
  const { loads: panelLoads, shown: panelShown, ready } = usePanelReveal(currentId !== undefined, currentId);
  // The values of the panel change with its rates: the currency before stays until they loaded for this one.
  const panelRow = useHeldRecord(detailsRow, ready);
  const { data: rates } = usePanelLoad<RateSummary | undefined>(
    currentId,
    () => (detailsCode === undefined ? Promise.resolve(undefined) : window.api.rates.summary(detailsCode)),
    [detailsCode, sync],
    panelLoads,
  );
  /** True while Resync Rates of the currency of the panel is open. */
  const [resyncing, setResyncing] = useState(false);
  /** Calls the backend, then shows what is stored, whatever the result; no row moves before the answer. */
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
      {detailsRow && panelRow && (
        <DetailsPanel
          waiting={!panelShown}
          title="Currency Details"
          details={currencyDetails(panelRow, sync, rates)}
          relations={null}
          action={{ label: 'Resync', icon: RefreshCw, onClick: () => setResyncing(true) }}
          onClose={() => {
            setDetailsId(undefined);
            // A panel closed while the page asked for loads stays closed.
            setOpenFirst(false);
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
            // The new default currency moves to the end of the defaults: the whole list shows where it went.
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

/** Add to Default Currencies of user-interface.md 5.3, Default Currencies. */
function AddDefaultDialog({ code, onAdd, onClose }: { code: string; onAdd: () => Promise<void>; onClose: () => void }) {
  // While `favorite` runs: the buttons are disabled, X and Esc do nothing.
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
