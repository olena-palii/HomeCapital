import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { CircleAlert, Download, Plus, SquarePen, Trash2, TriangleAlert, Upload } from 'lucide-react';
import { AlertDialog, Button, RefreshPill, Spinner, TotalCard, useLoadingIndicator } from '../../components/base';
import { classes } from '../../styles/classes';
import {
  BulkUpdateDialog,
  CannotDeleteDialog,
  ConfirmDeleteDialog,
  DataTable,
  DataToolbar,
  DetailsPanel,
  Pagination,
  PanelLoadsContext,
  RecordDialog,
  isSelected,
  noSelection,
  selectedCount,
  useHeldRecord,
  usePanelLoad,
  usePanelReveal,
} from '../../components/data';
import type {
  CellValue,
  Column,
  Detail,
  DetailDivider,
  FormFields,
  PageContext,
  SaveErrors,
  Sort,
  ValueControl,
  WizardField,
} from '../../components/data';
import type { BatchDeleteResult, ListSummary, Result } from '@services';
import { countOf } from '../../format/formatters';
import { CellContent } from '../../components/data/table-cells';
import { ReportShownContext } from '../../components/reports/report-shown';
import { relationKey, relationLabel, relationPage, usePageLinks } from './relations';
import { editLockedNotice, lockedNotice, lockFields } from './locked';
import { PageTitle } from '../shared/PageTitle';
import { currencyControl, isCurrencyKey } from '../shared/currencyControl';
import type { PageBack } from '../shared/PageTitle';
import { toggledColumns, useDataPage } from './useDataPage';
import type { DataPageConfig, DataScope, ListPage } from './useDataPage';

export type DataPageProps<
  TRow extends { id: number },
  TFilter extends object,
  TValues,
  TPage extends ListPage<TRow> = ListPage<TRow>,
  TQuery extends object = TFilter,
  TChoices extends object = object,
> = {
  config: DataPageConfig<TRow, TFilter, TValues, TPage, TQuery, TChoices>;
  scope?: DataScope;
  onWrite?: () => void;
  initialFilters?: Partial<TFilter>;
  initialSort?: Sort;
  back?: PageBack;
  actions?: ReactNode;
  fileActions?: ReactNode;
};

function cellValue<TRow>(column: Column<TRow>, row: TRow): CellValue {
  return column.value ? column.value(row) : (row[column.id as keyof TRow] as CellValue);
}

function shownInDialog<TValues, TChoices>(
  field: FormFields<TValues, TChoices>[number],
  values: TValues,
  page: PageContext<TChoices>,
): boolean {
  const ignore = () => undefined;
  const control = field.render(
    { value: values[field.id], values, onChange: ignore, setValues: ignore, disabled: true, mode: 'edit' },
    page,
  );
  return control !== null && control !== undefined && control !== false;
}

const noValue = <span className="text-text-faint">{'\u2014'}</span>;

function detailValue<TRow>(column: Column<TRow>, row: TRow): ReactNode {
  if (column.kind === 'buttons') return null;
  const value = detailContent(column, row);
  const setsItsOwnFonts = Boolean(column.detail);
  return value !== null && value !== noValue && !setsItsOwnFonts && numericKinds.includes(column.kind) ? (
    <span className="font-numeric">{value}</span>
  ) : (
    value
  );
}

const numericKinds: Column<unknown>['kind'][] = ['date', 'amount', 'rate'];

function detailContent<TRow>(column: Column<TRow>, row: TRow): ReactNode {
  if (column.detail) {
    const own = column.detail(row);
    return own === '' || own === undefined ? noValue : own;
  }
  if (column.render) return column.render(row);
  const value = cellValue(column, row);
  if (value === null || value === undefined || value === '') return noValue;
  if (column.kind === 'text' || column.kind === 'longText') return String(value);
  const cell = <CellContent kind={column.kind} value={value} color={column.color?.(row)} icon={column.icon?.(row)} />;
  if (column.kind === 'flag')
    return (
      <span className="inline-flex items-center gap-2">
        {cell}
        {value ? 'Yes' : 'No'}
      </span>
    );
  if (column.kind === 'color')
    return (
      <span className="inline-flex items-center gap-2">
        {cell}
        <span className="font-numeric text-text-secondary">{String(value).toLowerCase()}</span>
      </span>
    );
  return cell;
}

async function saveErrors(write: () => Promise<Result<unknown>>): Promise<SaveErrors | null> {
  let result: Result<unknown>;
  try {
    result = await write();
  } catch (error) {
    return { fields: {}, message: error instanceof Error ? error.message : String(error) };
  }
  if (result.ok) return null;
  const fields: SaveErrors['fields'] = {};
  const others: string[] = [];
  for (const issue of result.issues) {
    if (issue.field === undefined) others.push(issue.message);
    else fields[issue.field] ??= issue.message;
  }
  return { fields, message: others.length > 0 ? others.join('\n') : null };
}

function messageOf(issues: { message: string }[]): string {
  return issues.map((issue) => issue.message).join('\n');
}

function today(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

type OpenDialog<TRow> =
  | { kind: 'add' }
  | { kind: 'edit'; row: TRow }
  | { kind: 'bulk'; common: Record<string, unknown> }
  | { kind: 'delete' }
  | { kind: 'deleteRow'; row: TRow }
  | { kind: 'kept'; names: string[]; reasons: string[] }
  | { kind: 'notUpdated'; count: number }
  | { kind: 'following'; count: number; fromRecord: number }
  | { kind: 'locked'; count: number }
  | { kind: 'exportFailed'; message: string }
  | { kind: 'import' }
  | { kind: 'section'; row: TRow }
  | { kind: 'action'; row: TRow }
  | null;

const firstOfItsField = (column: { id: string }, index: number, all: { id: string }[]) =>
  all.findIndex((other) => other.id === column.id) === index;

const TALL_AS_WORKING_AREA_FOR_REFRESH_PILL = 'min-h-full';

const ENDS_LEFT_OF_OPEN_PANEL = 'pr-(--details-width)';

const titleCase = (noun: string) => noun.replace(/\b\w/g, (letter) => letter.toUpperCase());

export function DataPage<
  TRow extends { id: number },
  TFilter extends object,
  TValues,
  TPage extends ListPage<TRow> = ListPage<TRow>,
  TQuery extends object = TFilter,
  TChoices extends object = object,
>({
  config,
  scope,
  onWrite,
  initialFilters,
  initialSort,
  back,
  actions,
  fileActions,
}: DataPageProps<TRow, TFilter, TValues, TPage, TQuery, TChoices>) {
  const links = usePageLinks();
  const openedWith = initialFilters ?? (links.filters as Partial<TFilter> | undefined);
  const state = useDataPage(config, scope, openedWith, initialSort);
  const context = { choices: state.choices, scope };
  const { batchUpdate } = config;
  const summary = (state.answer as { summary?: ListSummary & Record<string, ListSummary> } | undefined)?.summary;
  const totals = config.total === undefined ? [] : Array.isArray(config.total) ? config.total : [config.total];
  const summaryOf = (part: string | undefined) => (part === undefined ? summary : summary?.[part]);
  const [symbolsOfCurrenciesShown, setSymbolsOfCurrenciesShown] = useState<Record<string, string>>({});
  if (scope && symbolsOfCurrenciesShown[scope.currency] !== scope.currencySymbol)
    setSymbolsOfCurrenciesShown({ ...symbolsOfCurrenciesShown, [scope.currency]: scope.currencySymbol });
  const hides = config.filters?.hides?.(state.filters);
  const hidesKey = hides?.join(',');
  const hiddenByFilter = useRef<string[]>([]);
  const { setHidden } = state;
  useEffect(() => {
    if (!hides) return;
    const kept = state.hidden.filter((id) => !hiddenByFilter.current.includes(id));
    setHidden([...new Set([...kept, ...hides])]);
    hiddenByFilter.current = hides.filter((id) => !kept.includes(id));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the ids by their text: a render builds a new list
  }, [hidesKey]);
  const [open, setOpen] = useState<OpenDialog<TRow>>(null);
  const { reloadOn } = config;
  const [reloadPending, setReloadPending] = useState(false);
  useEffect(() => reloadOn?.(() => setReloadPending(true)), [reloadOn]);
  const answered = state.answer !== undefined || state.error;
  const opening = useLoadingIndicator(!answered);
  const hiddenUntilFirstAnswer = !answered && 'invisible';
  const onShown = useContext(ReportShownContext);
  useEffect(() => {
    if (answered || opening) onShown();
  }, [answered, opening, onShown]);
  const close = () => setOpen(null);
  const [detailsId, setDetailsId] = useState<number | null>(links.details ?? null);
  const rowsFreeToMove = (detailsId === null || config.reloadUnderDetails) && open === null;
  if (reloadPending && rowsFreeToMove) {
    setReloadPending(false);
    state.reload();
  }
  const [openFirstOfPageAsked, setOpenFirstOfPageAsked] = useState(false);
  let currentId = detailsId;
  const detailsAmongRows = state.rows.some((row) => row.id === detailsId);
  if (openFirstOfPageAsked && !state.loading) {
    setOpenFirstOfPageAsked(false);
    if (!detailsAmongRows) {
      currentId = state.rows[0]?.id ?? null;
      setDetailsId(currentId);
    }
  } else if (detailsId !== null && !state.loading && !detailsAmongRows) {
    currentId = null;
    setDetailsId(null);
  }
  const detailsRow = state.rows.find((row) => row.id === currentId);
  const shownId = detailsRow?.id;
  const stepPage = (step: -1 | 1) => {
    const next = state.page + step;
    if (next < 1 || next > Math.ceil(state.total / state.pageSize)) return;
    state.setPage(next);
    setOpenFirstOfPageAsked(true);
  };
  const panelId = currentId ?? undefined;
  const { loads: panelLoads, shown: panelShown, ready: panelReady } = usePanelReveal(panelId !== undefined, panelId);
  const panelRow = useHeldRecord(detailsRow, panelReady);
  const loadRelations = config.details?.relations;
  const { data: relations, loaded: relationsLoaded } = usePanelLoad(
    loadRelations && panelId,
    () => (loadRelations && panelId !== undefined ? loadRelations(panelId).catch(() => []) : Promise.resolve([])),
    [state.answer],
    panelLoads,
  );
  const loadHistory = config.details?.history;
  const { data: history } = usePanelLoad(
    loadHistory && panelId,
    () => (loadHistory && panelId !== undefined ? loadHistory(panelId).catch(() => []) : Promise.resolve([])),
    [state.answer],
    panelLoads,
  );
  const loadSection = config.details?.section?.load;
  const { data: sectionLines } = usePanelLoad(
    loadSection && panelId,
    () => (loadSection && detailsRow ? loadSection(detailsRow).catch(() => []) : Promise.resolve([])),
    [state.answer],
    panelLoads,
  );
  const defaults = Object.fromEntries(
    config.fields.map((field) => [field.id, field.initialValue?.(state.choices) ?? field.defaultValue]),
  ) as TValues;
  const valuesOf =
    config.valuesOf ??
    ((row: TRow) =>
      Object.fromEntries(config.fields.map((field) => [field.id, row[field.id as keyof TRow]])) as TValues);
  const openBulk = async () => {
    let shared: Record<string, unknown> = {};
    try {
      const result = await config.batchValues?.(state.selected());
      if (result?.ok) shared = result.data;
    } catch {
      shared = {};
    }
    const held = valuesOf(shared as TRow) as Record<string, unknown>;
    const common = Object.keys(shared).filter((key) => shared[key] !== null && key in held);
    setOpen({ kind: 'bulk', common: Object.fromEntries(common.map((key) => [key, held[key]])) });
  };

  const written = () => {
    state.reload();
    links.onWrite?.();
    if (scope) onWrite?.();
  };

  const save = async (write: () => Promise<Result<unknown>>, clearSelection = false): Promise<SaveErrors | null> => {
    const errors = await saveErrors(write);
    if (errors) return errors;
    close();
    if (clearSelection) state.setSelection(noSelection);
    written();
    return null;
  };

  const saveBulk = async (patch: Partial<TValues>): Promise<SaveErrors | null> => {
    if (!batchUpdate) return null;
    let rejected = 0;
    let following = 0;
    let fromRecord = 0;
    let locked = 0;
    const errors = await save(async () => {
      const result = await batchUpdate(state.selected(), patch);
      if (result.ok) ({ rejected = 0, following = 0, fromRecord = 0, locked = 0 } = result.data);
      return result;
    }, true);
    if (!errors && rejected > 0) setOpen({ kind: 'notUpdated', count: rejected });
    else if (!errors && ((following > 0 && config.bulkFollowing) || (fromRecord > 0 && config.bulkFromRecord)))
      setOpen({ kind: 'following', count: following, fromRecord });
    else if (!errors && locked > 0 && config.bulkLocked) setOpen({ kind: 'locked', count: locked });
    return errors;
  };

  const valueControl = (key: keyof TValues & string): ValueControl | undefined => {
    const own = config.import?.controls?.[key];
    if (own) return own(context);
    return isCurrencyKey(key) ? currencyControl(config.import?.labels?.[key] ?? key) : undefined;
  };

  const importFields: WizardField[] = [
    ...(config.import?.required ?? []).map((key) => ({ key, required: true })),
    ...(config.import?.optional ?? []).map((key) => ({ key, required: false })),
  ].map(({ key, required }) => ({
    key,
    required,
    label: config.import?.labels?.[key] ?? key,
    aliases: config.import?.aliases?.[key],
    control: valueControl(key),
    amount: key === 'original_amount' || undefined,
    handOnly: config.import?.handOnly?.includes(key) || undefined,
  }));

  const showsOriginalAmounts = scope?.converted === false;
  const columns = useMemo(
    () => toggledColumns(config.columns, !showsOriginalAmounts),
    [config.columns, showsOriginalAmounts],
  );
  const selectionDeletable =
    !config.deletable ||
    state.rows.every((row) => !isSelected(state.selection, row.id) || (config.deletable?.(row) ?? true));

  const detailColumns = useMemo(() => {
    const fieldIndex = (id: string) => {
      const own = config.columns.find((column) => column.id === id);
      const ids = [id, `${id}_id`, own?.sortBy, own?.original?.id];
      return config.fields.findIndex((field) => ids.includes(field.id));
    };
    const shown = config.columns.map(({ original: field, ...column }) =>
      field
        ? {
            ...column,
            header: field.header,
            rowLabel: field.detailLabel,
            value: field.detailValue ?? ((row: TRow) => row[field.id as keyof TRow] as CellValue),
          }
        : { ...column, rowLabel: undefined },
    );
    const listed = config.details?.order
      ? config.details.order.flatMap((id) => shown.filter((column) => column.id === id))
      : [...shown].sort((a, b) => {
          const [first, second] = [fieldIndex(a.id), fieldIndex(b.id)];
          return (first < 0 ? Infinity : first) - (second < 0 ? Infinity : second);
        });
    return listed.map((column) => ({ column, field: config.fields[fieldIndex(column.id)] }));
  }, [config]);

  const shownColumns = config.columns.filter((column) => !state.hidden.includes(column.id));
  const exportColumns = shownColumns
    .flatMap((column) =>
      showsOriginalAmounts && column.original
        ? [column.original]
        : (column.exportColumns ?? [{ id: column.id, header: column.exportHeader ?? column.header }]),
    )
    .filter(firstOfItsField);

  const exportCsv = async () => {
    const fail = (message: string) => setOpen({ kind: 'exportFailed', message });
    if (!config.export) return;
    try {
      const exported = await config.export(
        state.matching,
        exportColumns.map((column) => column.id),
      );
      if (!exported.ok) return fail(messageOf(exported.issues));
      const [, ...rows] = exported.data;
      const header = exportColumns.map((column) => column.header);
      const yearOfRecords = scope && scope.year !== 'all' && !config.fileWithoutYear ? `-${scope.year}` : '';
      const saved = await window.api.files.saveCsv(`${config.fileName}${yearOfRecords}-${today()}.csv`, [
        header,
        ...rows,
      ]);
      if (!saved.ok) fail(messageOf(saved.issues));
    } catch (error) {
      fail(error instanceof Error ? error.message : String(error));
    }
  };

  const afterImport = () => {
    state.setSelection(noSelection);
    state.setPage(1);
    written();
  };

  const remove = async (row?: TRow) => {
    let kept: BatchDeleteResult<TRow>['errors'] = [];
    const errors = await save(async () => {
      const result = await config.batchDelete(row ? [row.id] : state.selected());
      if (result.ok) kept = result.data.errors;
      return result;
    }, !row);
    if (!errors && row && kept.length === 0) {
      if (state.selection.all)
        state.setSelection({ all: true, except: state.selection.except.filter((id) => id !== row.id) });
      else state.setSelection({ all: false, ids: state.selection.ids.filter((id) => id !== row.id) });
    }
    if (errors) return errors.message;
    if (kept.length > 0) {
      const reasons = [...new Set(kept.map((error) => error.message))];
      setOpen({ kind: 'kept', names: kept.map((error) => config.rowName(error.row)), reasons });
    }
    return null;
  };

  const [deleteNote, setDeleteNote] = useState<string | null>(null);
  const latestDeleteNoteAsked = useRef(0);
  const askDelete = (row?: TRow) => {
    const asked = ++latestDeleteNoteAsked.current;
    const show = (note: string | null) => {
      if (asked !== latestDeleteNoteAsked.current) return;
      setDeleteNote(note);
      setOpen(row ? { kind: 'deleteRow', row } : { kind: 'delete' });
    };
    if (!config.deleteNote) return show(null);
    const count = row ? 1 : selectedCount(state.selection, state.total);
    const askWithoutNote = () => show(null);
    void config.deleteNote(row ? [row.id] : state.selected(), count).then(show, askWithoutNote);
  };

  const { create, update } = config;
  const editNotice = (row: TRow) =>
    (config.locked?.(row) ?? []).length > 0 ? lockedNotice(config.lockedNotice ?? editLockedNotice) : undefined;

  const nothingToExportOnceAnswered = answered && (state.total === 0 || shownColumns.length === 0);
  const reloadsByItself = Boolean(reloadOn);

  return (
    <div className={classes('relative flex flex-col', TALL_AS_WORKING_AREA_FOR_REFRESH_PILL)}>
      <div className="flex flex-col gap-4">
        <PageTitle
          title={config.title}
          back={back ?? links.back}
          actions={
            <>
              {actions}
              {config.create && (
                <Button variant="primary" icon={Plus} size="fit" onClick={() => setOpen({ kind: 'add' })}>
                  Add
                </Button>
              )}
              {fileActions}
              {config.import && (
                <Button variant="secondary" icon={Upload} size="wide" onClick={() => setOpen({ kind: 'import' })}>
                  Import CSV
                </Button>
              )}
              {config.export && (
                <Button
                  variant="secondary"
                  icon={Download}
                  size="wide"
                  onClick={() => void exportCsv()}
                  disabled={nothingToExportOnceAnswered}
                >
                  Export CSV
                </Button>
              )}
            </>
          }
        />
        <div className={classes('contents', hiddenUntilFirstAnswer)}>
          {scope && totals.length > 0 && (
            <div className="flex flex-wrap gap-3 self-start">
              {totals.map(({ label, noun, part }) => {
                const shown = summaryOf(part);
                const currency = shown?.currency ?? scope.currency;
                return (
                  <TotalCard
                    key={label}
                    title={label}
                    amount={shown?.totalAmount ?? 0}
                    currency={currency}
                    currencySymbol={symbolsOfCurrenciesShown[currency] ?? scope.currencySymbol}
                    count={shown?.count ?? state.total}
                    unconverted={shown?.unconverted ?? 0}
                    noun={noun}
                    footer={`${scope.year === 'all' ? 'All years' : scope.year} · ${currency} · ${scope.converted ? 'Table in converted currency' : 'Table in original currency'}`}
                    className="min-w-80 self-start"
                  />
                );
              })}
            </div>
          )}
        </div>
        <DataToolbar
          toolbar={{
            search: state.search,
            onSearchChange: state.setSearch,
            columns: {
              all: config.columns,
              hidden: state.hidden,
              onChange: state.chooseColumns,
              defaults: { hidden: state.defaultHidden, onReset: state.showDefaultColumns },
              withData: state.columnsWithData,
              presets: config.filledColumns && [
                {
                  label: 'Columns with data',
                  checked: state.columnsWithData,
                  onSelect: () => state.setColumnsWithData(!state.columnsWithData),
                },
              ],
            },
            filters: config.filters && {
              content: config.filters.render(state.filters, state.setFilters, context),
              changed: state.filtersChanged,
              onReset: state.resetFilters,
              initialOpen: Boolean(openedWith && Object.keys(openedWith).length > 0),
            },
          }}
          selectionToolbar={{
            selection: state.selection,
            total: state.total,
            onChange: state.setSelection,
            actions: (
              <>
                {config.bulk && config.batchUpdate && (
                  <Button variant="accent" toolbar icon={SquarePen} onClick={() => void openBulk()}>
                    Update
                  </Button>
                )}
                {selectionDeletable && (
                  <Button variant="danger" toolbar icon={Trash2} onClick={() => askDelete()}>
                    Delete
                  </Button>
                )}
              </>
            ),
          }}
        />
        <div className={classes('contents', hiddenUntilFirstAnswer)}>
          <DataTable
            label={config.title}
            columns={columns}
            rows={state.rows}
            sort={state.sort}
            onSortChange={state.setSort}
            total={state.total}
            selection={state.selection}
            onSelectionChange={state.setSelection}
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
            onEdit={config.update && ((row) => setOpen({ kind: 'edit', row }))}
            onDelete={(row) => askDelete(row)}
            canDelete={config.deletable}
            onRowClick={(row) => setDetailsId(row.id)}
            activeId={shownId}
            onPageStep={stepPage}
          />
          <div className={classes(panelShown && ENDS_LEFT_OF_OPEN_PANEL)}>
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
          <PanelLoadsContext value={panelLoads}>
            <DetailsPanel
              waiting={!panelShown}
              title={config.details?.title ?? `${titleCase(config.recordName)} Details`}
              details={detailColumns.flatMap(({ column, field }): (Detail | DetailDivider)[] => {
                if (field && !shownInDialog(field, valuesOf(panelRow), context)) return [];
                const after = (column.detailAfter ?? [])
                  .map(({ label, value }) => ({ label: label(panelRow), value: value(panelRow) }))
                  .filter((detail) => detail.value !== null);
                if (column.detailRows)
                  return [
                    ...column.detailRows.flatMap((line): (Detail | DetailDivider)[] => {
                      if ('divider' in line) return line.divider(panelRow) ? [{ divider: true as const }] : [];
                      const shown = line.value(panelRow);
                      return shown === null
                        ? []
                        : [{ label: line.label, value: shown === '' ? noValue : shown, longText: line.longText }];
                    }),
                    ...after,
                  ];
                const value = detailValue(column, panelRow);
                const label = column.rowLabel?.(panelRow) ?? column.detailLabel ?? column.header;
                return value === null ? after : [{ label, value, longText: column.kind === 'longText' }, ...after];
              })}
              relations={
                !loadRelations
                  ? null
                  : relations
                    ? relations.map((relation) => ({
                        key: relationKey(relation),
                        label: relationLabel(relation),
                        onOpen: () => {
                          if (!relationsLoaded) return;
                          const target = relationPage(relation.table, detailsRow.id);
                          const own = config.details?.relationFilters?.[relation.table];
                          if (target)
                            links.open(own ? { ...target, filters: own(detailsRow.id, detailsRow, relation) } : target);
                        },
                      }))
                    : undefined
              }
              badge={config.details?.badge?.(panelRow)}
              action={
                config.details?.action && !config.details.action.hidden?.(panelRow)
                  ? {
                      label: config.details.action.label(panelRow),
                      icon: config.details.action.icon(panelRow),
                      onClick: () => setOpen({ kind: 'action', row: panelRow }),
                    }
                  : undefined
              }
              section={
                config.details?.section && {
                  title: config.details.section.title,
                  emptyText: config.details.section.emptyText,
                  lines: sectionLines,
                  onEdit: () => setOpen({ kind: 'section', row: panelRow }),
                }
              }
              history={history}
              onEdit={config.update && (() => setOpen({ kind: 'edit', row: panelRow }))}
              onDelete={config.deletable?.(panelRow) === false ? undefined : () => askDelete(panelRow)}
              onClose={() => {
                setDetailsId(null);
                setOpenFirstOfPageAsked(false);
              }}
            >
              {config.details?.extra?.(detailsRow, { scope, answer: state.answer, written, choices: state.choices })}
            </DetailsPanel>
          </PanelLoadsContext>
        )}
        {open?.kind === 'action' &&
          config.details?.action?.dialog(open.row, (saved) => {
            close();
            if (saved) written();
          })}
        {open?.kind === 'section' &&
          config.details?.section?.dialog(open.row, (saved) => {
            close();
            if (saved) written();
          })}
        {open?.kind === 'add' &&
          create &&
          (config.dialog?.({
            mode: 'add',
            initial: defaults,
            locked: [],
            page: context,
            onSave: (values) => save(() => create(values)),
            onClose: close,
          }) ?? (
            <RecordDialog
              title={`Add ${titleCase(config.recordName)}`}
              mode="add"
              fields={config.fields}
              page={context}
              initial={defaults}
              onSave={(values) => save(() => create(values))}
              onClose={close}
            />
          ))}
        {open?.kind === 'bulk' && config.bulk && batchUpdate && (
          <BulkUpdateDialog
            count={selectedCount(state.selection, state.total)}
            fields={config.fields}
            page={context}
            bulk={config.bulk}
            common={open.common as Partial<TValues>}
            onSave={(patch) => saveBulk(patch)}
            onClose={close}
          />
        )}
        {open?.kind === 'delete' && (
          <ConfirmDeleteDialog
            count={selectedCount(state.selection, state.total)}
            note={deleteNote}
            onDelete={() => remove()}
            onClose={close}
          />
        )}
        {open?.kind === 'deleteRow' && (
          <ConfirmDeleteDialog
            count={1}
            name={config.rowName(open.row)}
            note={deleteNote}
            onDelete={() => remove(open.row)}
            onClose={close}
          />
        )}
        {open?.kind === 'exportFailed' && (
          <AlertDialog
            tone="danger"
            icon={CircleAlert}
            title="Could not export"
            onClose={close}
            actions={
              <Button variant="primary" onClick={close}>
                OK
              </Button>
            }
          >
            <p className="whitespace-pre-line">{open.message}</p>
          </AlertDialog>
        )}
        {open?.kind === 'import' &&
          config.import?.dialog({
            fields: importFields,
            choices: state.choices,
            onImported: afterImport,
            onDownload: (kind, rows) => window.api.files.saveCsv(`${config.fileName}-${kind}-${today()}.csv`, rows),
            onClose: close,
          })}
        {open?.kind === 'kept' && (
          <CannotDeleteDialog
            recordName={config.recordName}
            names={open.names}
            reasons={open.reasons}
            onClose={close}
          />
        )}
        {open?.kind === 'locked' && config.bulkLocked && (
          <AlertDialog
            tone="neutral"
            icon={CircleAlert}
            title="Updated"
            onClose={close}
            actions={
              <Button variant="primary" onClick={close}>
                OK
              </Button>
            }
          >
            <p>{config.bulkLocked(open.count)}</p>
          </AlertDialog>
        )}
        {open?.kind === 'following' && (
          <AlertDialog
            tone="neutral"
            icon={CircleAlert}
            title="Updated"
            onClose={close}
            actions={
              <Button variant="primary" onClick={close}>
                OK
              </Button>
            }
          >
            {open.count > 0 && config.bulkFollowing && <p>{config.bulkFollowing(open.count)}</p>}
            {open.fromRecord > 0 && config.bulkFromRecord && <p>{config.bulkFromRecord(open.fromRecord)}</p>}
          </AlertDialog>
        )}
        {open?.kind === 'notUpdated' && (
          <AlertDialog
            tone="warning"
            icon={TriangleAlert}
            title="Cannot Update"
            onClose={close}
            actions={
              <Button variant="primary" onClick={close}>
                OK
              </Button>
            }
          >
            <p>
              <strong>Cannot update {countOf(open.count, config.recordName)}</strong>
              {config.bulkRejected ? `: ${config.bulkRejected}` : '.'}
            </p>
          </AlertDialog>
        )}
        {open?.kind === 'edit' &&
          update &&
          (config.dialog?.({
            mode: 'edit',
            initial: valuesOf(open.row),
            locked: config.locked?.(open.row) ?? [],
            notice: editNotice(open.row),
            page: context,
            onSave: (values) => save(() => update(open.row.id, values)),
            onClose: close,
          }) ?? (
            <RecordDialog
              title={`Edit ${titleCase(config.recordName)}`}
              mode="edit"
              fields={lockFields(config.fields, config.locked?.(open.row) ?? [])}
              page={context}
              initial={valuesOf(open.row)}
              notice={editNotice(open.row)}
              onSave={(values) => save(() => update(open.row.id, values))}
              onClose={close}
            />
          ))}
      </div>
      {state.stale && !reloadsByItself && <RefreshPill onRefresh={state.reload} />}
      {opening && (
        <div className="absolute inset-0 flex items-center justify-center">
          <Spinner />
        </div>
      )}
    </div>
  );
}
