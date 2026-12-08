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
  ImportWizard,
  Pagination,
  PanelLoadsContext,
  RecordDialog,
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
  ImportSetup,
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
  /** Left out by a page that does not depend on the year (Categories). */
  scope?: DataScope;
  /** Called after every write (add, edit, bulk update, delete, import) of a page with a `scope`. */
  onWrite?: () => void;
  /** Filters applied on mount (for example when deep-linking from a report). */
  initialFilters?: Partial<TFilter>;
  /** Sort applied on mount instead of `config.defaultSort` (for example when deep-linking from a report). */
  initialSort?: Sort;
  /** Shows a back arrow before the title, to the page that deep-linked here. */
  back?: PageBack;
  /** Buttons of the page's own in the title row, before Add: Sync prices of Stocks. */
  actions?: ReactNode;
  /** Buttons of a page's own file in the title row, after Add, where Import CSV and Export CSV stand. */
  fileActions?: ReactNode;
};

/** The value a column shows for a row. */
function cellValue<TRow>(column: Column<TRow>, row: TRow): CellValue {
  return column.value ? column.value(row) : (row[column.id as keyof TRow] as CellValue);
}

/**
 * Whether the Add / Edit dialog shows a field for a record with these values: a field that renders nothing is hidden.
 */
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

/** An empty value in the details panel. */
const noValue = <span className="text-text-faint">{'\u2014'}</span>;

/**
 * What the details panel shows for a column of a row (user-interface.md 4.1, Details Panel).
 * @returns the content, or `null` for a column the panel leaves out for this row.
 */
function detailValue<TRow>(column: Column<TRow>, row: TRow): ReactNode {
  if (column.kind === 'buttons') return null;
  const value = detailContent(column, row);
  // A date and a number are in the font the table writes them in; a column with its own content sets its fonts itself.
  return value !== null && value !== noValue && !column.detail && numericKinds.includes(column.kind) ? (
    <span className="font-numeric">{value}</span>
  ) : (
    value
  );
}

/** The kinds of column the table writes in the numeric font. */
const numericKinds: Column<unknown>['kind'][] = ['date', 'amount', 'rate'];

/** The content of `detailValue`, before the font of its kind. */
function detailContent<TRow>(column: Column<TRow>, row: TRow): ReactNode {
  if (column.detail) {
    const own = column.detail(row);
    return own === '' || own === undefined ? noValue : own;
  }
  if (column.render) return column.render(row);
  const value = cellValue(column, row);
  if (value === null || value === undefined || value === '') return noValue;
  // A text is whole in the panel, which cuts a value by its own width, not by the length the table cuts it at.
  if (column.kind === 'text' || column.kind === 'longText') return String(value);
  const cell = <CellContent kind={column.kind} value={value} color={column.color?.(row)} icon={column.icon?.(row)} />;
  // What the table shows as an icon alone is named in words after it, as the panel has the room the table lacks.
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
        {/* The code as the color field of the Add / Edit dialog writes it. */}
        <span className="font-numeric text-text-secondary">{String(value).toLowerCase()}</span>
      </span>
    );
  return cell;
}

/**
 * The errors of a write for a dialog: an issue with a field under that field (the first one per field), the others
 * and a failed call in its message.
 * @returns `null` when the write worked.
 */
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

/** What a field of the dialog holds, as a cell of an import file: a flag as Yes or No, anything else as text. */
function cellText(value: unknown): string {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
}

/** The messages of a failed `Result`, one per line. */
function messageOf(issues: { message: string }[]): string {
  return issues.map((issue) => issue.message).join('\n');
}

/** Today's local date as `YYYY-MM-DD`, for file names. */
function today(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** The dialog the page shows, if any. */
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

/** A record name as title words: "category" is "Category", "income category" "Income Category". */
const titleCase = (noun: string) => noun.replace(/\b\w/g, (letter) => letter.toUpperCase());

/** A page of the Data tab: title, toolbar, table, and pagination (user-interface.md 4.1). */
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
  // The filters the page was opened with: its own, or those of a link from another page.
  const openedWith = initialFilters ?? (links.filters as Partial<TFilter> | undefined);
  const state = useDataPage(config, scope, openedWith, initialSort);
  // What the filters and fields see besides their own value.
  const context = { choices: state.choices, scope };
  const { batchUpdate } = config;
  // A page with `total` lists records with a summary: one `ListSummary`, or one per part.
  const summary = (state.answer as { summary?: ListSummary & Record<string, ListSummary> } | undefined)?.summary;
  const totals = config.total === undefined ? [] : Array.isArray(config.total) ? config.total : [config.total];
  const summaryOf = (part: string | undefined) => (part === undefined ? summary : summary?.[part]);
  // The symbol of every currency the scope has had, so while a new currency loads the total keeps the currency and
  // symbol of the amount it shows.
  const [symbols, setSymbols] = useState<Record<string, string>>({});
  if (scope && symbols[scope.currency] !== scope.currencySymbol)
    setSymbols({ ...symbols, [scope.currency]: scope.currencySymbol });
  // The columns a filter hides are set when what it hides changes; Columns may change them until then. A column the
  // filter hid before is shown again, and one hidden in Columns stays hidden.
  const hides = config.filters?.hides?.(state.filters);
  const hidesKey = hides?.join(',');
  const hiddenByFilter = useRef<string[]>([]);
  const { setHidden } = state;
  useEffect(() => {
    if (!hides) return;
    const kept = state.hidden.filter((id) => !hiddenByFilter.current.includes(id));
    setHidden([...new Set([...kept, ...hides])]);
    // Only what the filter itself hid: a column hidden in Columns before is not shown by it again.
    hiddenByFilter.current = hides.filter((id) => !kept.includes(id));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the ids by their text: a render builds a new list
  }, [hidesKey]);
  const [open, setOpen] = useState<OpenDialog<TRow>>(null);
  /** How the last import was set, while the page is open: a file with the same columns opens set the same way. */
  const [lastImport, setLastImport] = useState<ImportSetup>();
  // What changes outside the page loads the rows again, without a notice: the page shows what is stored.
  const { reloadOn } = config;
  const [reloadPending, setReloadPending] = useState(false);
  useEffect(() => reloadOn?.(() => setReloadPending(true)), [reloadOn]);
  // Until the first answer or load error only the controls show, so the data appears at once: rows, total, and pages.
  const answered = state.answer !== undefined || state.error;
  const opening = useLoadingIndicator(!answered);
  const hidden = !answered && 'invisible';
  // The app keeps the page left in sight until this one has its first rows, or shows its spinner.
  const onShown = useContext(ReportShownContext);
  useEffect(() => {
    if (answered || opening) onShown();
  }, [answered, opening, onShown]);
  const close = () => setOpen(null);
  // The row of the details panel, while it is among the rows shown; its relations load again with every answer.
  // A page opened on a record shows its details once its rows load.
  const [detailsId, setDetailsId] = useState<number | null>(links.details ?? null);
  // The rows never move under an open details panel or dialog: the load waits until both are closed. A load that
  // moves no row waits for dialogs only.
  if (reloadPending && (detailsId === null || config.reloadUnderDetails) && open === null) {
    setReloadPending(false);
    state.reload();
  }
  // Set by Left or Right with the panel open: the panel shows the first record of the page asked for once it loads.
  const [openFirst, setOpenFirst] = useState(false);
  // The record of the panel in this render: the one it moves to once the rows it waits for loaded, so the panel never
  // passes through none on the way to it.
  let currentId = detailsId;
  const among = state.rows.some((row) => row.id === detailsId);
  if (openFirst && !state.loading) {
    setOpenFirst(false);
    if (!among) {
      currentId = state.rows[0]?.id ?? null;
      setDetailsId(currentId);
    }
  }
  // A row that left the rows shown (deleted, or another page of rows) takes its panel with it.
  else if (detailsId !== null && !state.loading && !among) {
    currentId = null;
    setDetailsId(null);
  }
  const detailsRow = state.rows.find((row) => row.id === currentId);
  const shownId = detailsRow?.id;
  /** The page before or after, with the details of its first record; nothing past the first or the last page. */
  const stepPage = (step: -1 | 1) => {
    const next = state.page + step;
    if (next < 1 || next > Math.ceil(state.total / state.pageSize)) return;
    state.setPage(next);
    setOpenFirst(true);
  };
  // Every section of the panel loads through the panel, which opens once they are loaded and keeps what each showed
  // until that of the next row loads (user-interface.md 4.1, Details Panel). The panel stays open, and its record
  // stays the one loaded for, while Left or Right loads another page of rows.
  const panelId = currentId ?? undefined;
  const { loads: panelLoads, shown: panelShown, ready: panelReady } = usePanelReveal(panelId !== undefined, panelId);
  // The values of the panel change with its sections: the row before stays shown until they loaded for this one.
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
  // The values Add opens with, from the choices loaded by now.
  const defaults = Object.fromEntries(
    config.fields.map((field) => [field.id, field.initialValue?.(state.choices) ?? field.defaultValue]),
  ) as TValues;
  /** The Edit values of a row: by default the row's fields of the same keys. */
  const valuesOf =
    config.valuesOf ??
    ((row: TRow) =>
      Object.fromEntries(config.fields.map((field) => [field.id, row[field.id as keyof TRow]])) as TValues);
  /**
   * Opens Bulk Update with the values the selected rows share, as the form holds them; a load that fails opens it
   * with none.
   */
  const openBulk = async () => {
    let shared: Record<string, unknown> = {};
    try {
      const result = await config.batchValues?.(state.selected());
      if (result?.ok) shared = result.data;
    } catch {
      // Bulk Update still works from its usual starts.
    }
    const held = valuesOf(shared as TRow) as Record<string, unknown>;
    const common = Object.keys(shared).filter((key) => shared[key] !== null && key in held);
    setOpen({ kind: 'bulk', common: Object.fromEntries(common.map((key) => [key, held[key]])) });
  };

  /** After a write: the rows and choices load again, and the header learns of it, as the years may have changed. */
  const written = () => {
    state.reload();
    links.onWrite?.();
    if (scope) onWrite?.();
  };

  /**
   * Writes; when it worked, closes the dialog and loads the rows again, otherwise gives the errors to show.
   * @param clearSelection - true for a write to the selected records, which ends the selection.
   */
  const save = async (write: () => Promise<Result<unknown>>, clearSelection = false): Promise<SaveErrors | null> => {
    const errors = await saveErrors(write);
    if (errors) return errors;
    close();
    if (clearSelection) state.setSelection(noSelection);
    written();
    return null;
  };

  /**
   * Bulk Update: writes the selected records; when the backend kept some of them as they were, says how many after
   * the dialog closes.
   */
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

  /**
   * The control of a value set by hand in the import wizard: the control the page gives for the field, or the field
   * of the dialog. A dialog field sees the other fields that have a value set by hand, and sets only its own value.
   */
  const valueControl = (key: keyof TValues & string): ValueControl | undefined => {
    const own = config.import?.controls?.[key];
    if (own) return own(context);
    const field = config.fields.find((candidate) => candidate.id === key);
    // A currency the dialog does not have is picked from every currency, not typed.
    if (!field && isCurrencyKey(key)) return currencyControl(config.import?.labels?.[key] ?? key);
    if (!field) return undefined;
    const cell = config.import?.cells?.[key];
    return {
      start: field.initialValue?.(context.choices) ?? field.defaultValue,
      render: ({ value, onChange, values }) =>
        field.render(
          {
            value: value as never,
            values: values as TValues,
            onChange,
            setValues: (patch) => {
              if (field.id in patch) onChange(patch[field.id]);
            },
            disabled: false,
            mode: 'bulk',
          },
          context,
        ),
      text: (value, values) =>
        cell ? cell(value as never, context.choices, values as Partial<TValues>) : cellText(value),
    };
  };

  /** The wizard's fields: the required, then the optional ones, with their import labels or those of the dialog. */
  const importFields: WizardField[] = [
    ...(config.import?.required ?? []).map((key) => ({ key, required: true })),
    ...(config.import?.optional ?? []).map((key) => ({ key, required: false })),
  ].map(({ key, required }) => ({
    key,
    required,
    label: config.import?.labels?.[key] ?? config.fields.find((field) => field.id === key)?.label ?? key,
    aliases: config.import?.aliases?.[key],
    control: valueControl(key),
    // The amount of a record: the wizard offers what to do with the sign of its column.
    amount: key === (config.import?.amount ?? 'original_amount') || undefined,
    handOnly: config.import?.handOnly?.includes(key) || undefined,
  }));

  /** True while the amounts toggle shows original amounts: a column with `original` shows that field. */
  const original = scope?.converted === false;
  // One array per state, so the table keeps its column definitions and rows between renders.
  const columns = useMemo(() => toggledColumns(config.columns, !original), [config.columns, original]);

  // The values of the details panel: the columns with the dialog field each one shows, in the order of the dialog
  // fields, then the columns without a field; or in the order the page gives.
  const detailColumns = useMemo(() => {
    const fieldIndex = (id: string) => {
      const own = config.columns.find((column) => column.id === id);
      const ids = [id, `${id}_id`, own?.sortBy, own?.original?.id];
      return config.fields.findIndex((field) => ids.includes(field.id));
    };
    // An amount and its currency are always the original ones, whatever the table shows, under their own names.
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
  /** The field and the file header of a shown column: its original ones with original amounts. */
  const exportColumns = shownColumns
    .flatMap((column) =>
      original && column.original
        ? [column.original]
        : (column.exportColumns ?? [{ id: column.id, header: column.exportHeader ?? column.header }]),
    )
    // Two columns may show one field of the file, such as the converted currency of two amounts: it is written once.
    .filter((column, index, all) => all.findIndex((other) => other.id === column.id) === index);

  /** Exports every matching record with the shown columns, headed by their full names, and saves the file. */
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
      // The year of the records, when one is selected (user-interface.md 4.6).
      const year = scope && scope.year !== 'all' && !config.fileWithoutYear ? `-${scope.year}` : '';
      const saved = await window.api.files.saveCsv(`${config.fileName}${year}-${today()}.csv`, [header, ...rows]);
      if (!saved.ok) fail(messageOf(saved.issues));
    } catch (error) {
      fail(error instanceof Error ? error.message : String(error));
    }
  };

  /**
   * After an import call settles, whatever its result and whether or not the wizard is still open: the records load
   * again from page 1, with the selection cleared.
   */
  const afterImport = () => {
    state.setSelection(noSelection);
    state.setPage(1);
    written();
  };

  /**
   * Deletes the selection, or one row by its own Delete button; when some records were kept, Cannot Delete names them.
   * One row leaves the rest of the selection as it is; the selection ends after deleting the selection.
   */
  const remove = async (row?: TRow) => {
    let kept: BatchDeleteResult<TRow>['errors'] = [];
    const errors = await save(async () => {
      const result = await config.batchDelete(row ? [row.id] : state.selected());
      if (result.ok) kept = result.data.errors;
      return result;
    }, !row);
    // A deleted row leaves the selection; a kept one stays as it was.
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

  // What Confirm Deletion adds to its question, asked for before it opens.
  const [deleteNote, setDeleteNote] = useState<string | null>(null);
  // Counts the times the note was asked for: an answer to an earlier asking is for other records, and is dropped.
  const noteAsked = useRef(0);
  /** Opens Confirm Deletion for the selection, or for one row; with a note, once the note is known, so it opens whole. */
  const askDelete = (row?: TRow) => {
    const asked = ++noteAsked.current;
    const show = (note: string | null) => {
      if (asked !== noteAsked.current) return;
      setDeleteNote(note);
      setOpen(row ? { kind: 'deleteRow', row } : { kind: 'delete' });
    };
    if (!config.deleteNote) return show(null);
    const count = row ? 1 : selectedCount(state.selection, state.total);
    // Without its note, the dialog still asks.
    void config.deleteNote(row ? [row.id] : state.selected(), count).then(show, () => show(null));
  };

  // Absent on a page whose records come only from an import and are never edited.
  const { create, update } = config;
  /** The notice of Edit of a record made of a transaction; none for another record. */
  const editNotice = (row: TRow) =>
    (config.locked?.(row) ?? []).length > 0 ? lockedNotice(config.lockedNotice ?? editLockedNotice) : undefined;

  return (
    // At least as tall as the working area, so the refresh pill sits at its bottom on a short page too.
    <div className="relative flex min-h-full flex-col">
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
                  // Nothing to export: no matching records, or no column shown. Before the first answer it looks as
                  // usual, so the title row stays the same while the page opens.
                  disabled={answered && (state.total === 0 || shownColumns.length === 0)}
                >
                  Export CSV
                </Button>
              )}
            </>
          }
        />
        {/* The data hides until the first answer; its wrappers lay their children out as the page's own. */}
        <div className={classes('contents', hidden)}>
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
                    currencySymbol={symbols[currency] ?? scope.currencySymbol}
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
                <Button variant="danger" toolbar icon={Trash2} onClick={() => askDelete()}>
                  Delete
                </Button>
              </>
            ),
          }}
        />
        <div className={classes('contents', hidden)}>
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
            onRowClick={config.rowOpens === false ? undefined : (row) => setDetailsId(row.id)}
            activeId={shownId}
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
          <PanelLoadsContext value={panelLoads}>
            <DetailsPanel
              waiting={!panelShown}
              title={config.details?.title ?? `${titleCase(config.recordName)} Details`}
              details={detailColumns.flatMap(({ column, field }): (Detail | DetailDivider)[] => {
                // A value whose field the dialog does not show for this record is left out.
                if (field && !shownInDialog(field, valuesOf(panelRow), context)) return [];
                const after = (column.detailAfter ?? [])
                  .map(({ label, value }) => ({ label: label(panelRow), value: value(panelRow) }))
                  .filter((detail) => detail.value !== null);
                if (column.detailRows)
                  return [
                    ...column.detailRows.flatMap((line): (Detail | DetailDivider)[] => {
                      if ('divider' in line) return line.divider(panelRow) ? [{ divider: true as const }] : [];
                      const shown = line.value(panelRow);
                      // A value that is not set is the empty value of the panel; `null` leaves the row out.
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
                        // A table may be listed once per operation: the transactions an import created, updated, ...
                        key: relationKey(relation),
                        label: relationLabel(relation),
                        onOpen: () => {
                          // The links of the row before open nothing while those of this one load.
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
              onDelete={() => askDelete(panelRow)}
              onClose={() => {
                setDetailsId(null);
                // A panel closed while the page asked for loads stays closed.
                setOpenFirst(false);
              }}
            >
              {config.details?.extra?.(detailsRow, { scope, answer: state.answer, written })}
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
          config.import?.dialog?.({
            fields: importFields,
            choices: state.choices,
            onImported: afterImport,
            onDownload: (kind, rows) => window.api.files.saveCsv(`${config.fileName}-${kind}-${today()}.csv`, rows),
            onClose: close,
          })}
        {open?.kind === 'import' && config.import?.run && (
          <ImportWizard
            recordName={config.recordName}
            fields={importFields}
            oneOf={config.import.oneOf}
            modes={config.import.modes}
            onImport={(rows, columns, more) =>
              (config.import?.run as NonNullable<NonNullable<typeof config.import>['run']>)(
                rows,
                columns,
                more,
              ).finally(afterImport)
            }
            confirmFields={config.import.confirmFields}
            confirmValues={config.import.confirmValues}
            onDownload={(kind, rows) => window.api.files.saveCsv(`${config.fileName}-${kind}-${today()}.csv`, rows)}
            remembered={lastImport}
            onRemember={setLastImport}
            onClose={close}
          />
        )}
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
      {/* A page that loads its rows again by itself needs no notice. */}
      {state.stale && !reloadOn && <RefreshPill onRefresh={state.reload} />}
      {opening && (
        <div className="absolute inset-0 flex items-center justify-center">
          <Spinner />
        </div>
      )}
    </div>
  );
}
