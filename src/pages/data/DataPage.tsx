import { useMemo, useState } from 'react';
import { CircleAlert, Download, Plus, SquarePen, Trash2, Upload } from 'lucide-react';
import { AlertDialog, Button, RefreshPill, Spinner, useLoadingIndicator } from '../../components/base';
import { classes } from '../../styles/classes';
import {
  BulkUpdateDialog,
  CannotDeleteDialog,
  ConfirmDeleteDialog,
  DataTable,
  DataToolbar,
  ImportWizard,
  Pagination,
  RecordDialog,
  noSelection,
  selectedCount,
} from '../../components/data';
import { TotalCard } from '../../components/reports';
import type { CellValue, SaveErrors, Sort } from '../../components/data';
import type { BatchDeleteResult, ListSummary, Result } from '@services';
import { PageTitle } from '../PageTitle';
import type { PageBack } from '../PageTitle';
import { useDataPage } from './useDataPage';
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
};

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
  | { kind: 'bulk' }
  | { kind: 'delete' }
  | { kind: 'deleteRow'; row: TRow }
  | { kind: 'kept'; names: string[]; reasons: string[] }
  | { kind: 'exportFailed'; message: string }
  | { kind: 'import' }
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
}: DataPageProps<TRow, TFilter, TValues, TPage, TQuery, TChoices>) {
  const state = useDataPage(config, scope, initialFilters, initialSort);
  // What the filters and fields see besides their own value.
  const context = { choices: state.choices, scope };
  const { batchUpdate } = config;
  // A page with `total` lists records with a summary.
  const summary = (state.answer as { summary?: ListSummary } | undefined)?.summary;
  // The symbol of every currency the scope has had, so while a new currency loads the total keeps the currency and
  // symbol of the amount it shows.
  const [symbols, setSymbols] = useState<Record<string, string>>({});
  if (scope && symbols[scope.currency] !== scope.currencySymbol)
    setSymbols({ ...symbols, [scope.currency]: scope.currencySymbol });
  const totalCurrency = summary?.currency ?? scope?.currency ?? '';
  const [open, setOpen] = useState<OpenDialog<TRow>>(null);
  // Until the first answer or load error only the controls show, so the data appears at once: rows, total, and pages.
  const answered = state.answer !== undefined || state.error;
  const opening = useLoadingIndicator(!answered);
  const hidden = !answered && 'invisible';
  const close = () => setOpen(null);
  // The values Add opens with, from the choices loaded by now.
  const defaults = Object.fromEntries(
    config.fields.map((field) => [field.id, field.initialValue?.(state.choices) ?? field.defaultValue]),
  ) as TValues;
  /** The Edit values of a row: by default the row's fields of the same keys. */
  const valuesOf =
    config.valuesOf ??
    ((row: TRow) =>
      Object.fromEntries(config.fields.map((field) => [field.id, row[field.id as keyof TRow]])) as TValues);

  /** After a write: the rows and choices load again, and the header learns of it, as the years may have changed. */
  const written = () => {
    state.reload();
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

  /** The wizard's fields: the required, then the optional ones, with their import labels or those of the dialog. */
  const importFields = [
    ...config.import.required.map((key) => ({ key, required: true })),
    ...config.import.optional.map((key) => ({ key, required: false })),
  ].map(({ key, required }) => ({
    key,
    required,
    label: config.import.labels?.[key] ?? config.fields.find((field) => field.id === key)?.label ?? key,
    aliases: config.import.aliases?.[key],
  }));

  /** True while the amounts toggle shows original amounts: a column with `original` shows that field. */
  const original = scope?.converted === false;
  // One array per state, so the table keeps its column definitions and rows between renders.
  const columns = useMemo(
    () =>
      original
        ? config.columns.map(({ original: field, ...column }) =>
            field ? { ...column, value: (row: TRow) => row[field.id as keyof TRow] as CellValue } : column,
          )
        : config.columns,
    [config.columns, original],
  );

  const shownColumns = config.columns.filter((column) => !state.hidden.includes(column.id));
  /** The field and the file header of a shown column: its original ones with original amounts. */
  const exportColumns = shownColumns.map((column) =>
    original && column.original ? column.original : { id: column.id, header: column.exportHeader ?? column.header },
  );

  /** Exports every matching record with the shown columns, headed by their full names, and saves the file. */
  const exportCsv = async () => {
    const fail = (message: string) => setOpen({ kind: 'exportFailed', message });
    try {
      const exported = await config.export(
        state.matching,
        exportColumns.map((column) => column.id),
      );
      if (!exported.ok) return fail(messageOf(exported.issues));
      const [, ...rows] = exported.data;
      const header = exportColumns.map((column) => column.header);
      // The year of the records, when one is selected (user-interface.md 4.6).
      const year = scope && scope.year !== 'all' ? `-${scope.year}` : '';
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

  return (
    // At least as tall as the working area, so the refresh pill sits at its bottom on a short page too.
    <div className="relative flex min-h-full flex-col">
      <div className="flex flex-col gap-4">
        <PageTitle
          title={config.title}
          back={back}
          actions={
            <>
              <Button variant="primary" icon={Plus} size="fit" onClick={() => setOpen({ kind: 'add' })}>
                Add
              </Button>
              <Button variant="secondary" icon={Upload} size="wide" onClick={() => setOpen({ kind: 'import' })}>
                Import CSV
              </Button>
              <Button
                variant="secondary"
                icon={Download}
                size="wide"
                onClick={() => void exportCsv()}
                // Nothing to export: no matching records, or no column shown. Before the first answer it looks as usual,
                // so the title row stays the same while the page opens.
                disabled={answered && (state.total === 0 || shownColumns.length === 0)}
              >
                Export CSV
              </Button>
            </>
          }
        />
        {/* The data hides until the first answer; its wrappers lay their children out as the page's own. */}
        <div className={classes('contents', hidden)}>
          {config.total && scope && (
            <TotalCard
              title={config.total.label}
              amount={summary?.totalAmount ?? 0}
              currency={totalCurrency}
              currencySymbol={symbols[totalCurrency] ?? scope.currencySymbol}
              count={summary?.count ?? state.total}
              unconverted={summary?.unconverted ?? 0}
              noun={config.total.noun}
              footer={`${scope.year === 'all' ? 'All years' : scope.year} · ${totalCurrency} · ${scope.converted ? 'Table in converted currency' : 'Table in original currency'}`}
              className="min-w-80 self-start"
            />
          )}
        </div>
        <DataToolbar
          toolbar={{
            search: state.search,
            onSearchChange: state.setSearch,
            columns: { all: config.columns, hidden: state.hidden, onChange: state.setHidden },
            filters: config.filters && {
              content: config.filters.render(state.filters, state.setFilters, context),
              changed: state.filtersChanged,
              onReset: state.resetFilters,
              initialOpen: Boolean(initialFilters && Object.keys(initialFilters).length > 0),
            },
          }}
          selectionToolbar={{
            selection: state.selection,
            total: state.total,
            onChange: state.setSelection,
            actions: (
              <>
                {config.bulk && config.batchUpdate && (
                  <Button variant="accent" toolbar icon={SquarePen} onClick={() => setOpen({ kind: 'bulk' })}>
                    Update
                  </Button>
                )}
                <Button variant="danger" toolbar icon={Trash2} onClick={() => setOpen({ kind: 'delete' })}>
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
            onEdit={(row) => setOpen({ kind: 'edit', row })}
            onDelete={(row) => setOpen({ kind: 'deleteRow', row })}
          />
          <Pagination
            page={state.page}
            pageSize={state.pageSize}
            total={state.total}
            onPageChange={state.setPage}
            onPageSizeChange={state.setPageSize}
          />
        </div>
        {open?.kind === 'add' && (
          <RecordDialog
            title={`Add ${titleCase(config.recordName)}`}
            fields={config.fields}
            page={context}
            initial={defaults}
            onSave={(values) => save(() => config.create(values))}
            onClose={close}
          />
        )}
        {open?.kind === 'bulk' && config.bulk && batchUpdate && (
          <BulkUpdateDialog
            count={selectedCount(state.selection, state.total)}
            fields={config.fields}
            page={context}
            bulk={config.bulk}
            onSave={(patch) => save(() => batchUpdate(state.selected(), patch), true)}
            onClose={close}
          />
        )}
        {open?.kind === 'delete' && (
          <ConfirmDeleteDialog
            count={selectedCount(state.selection, state.total)}
            onDelete={() => remove()}
            onClose={close}
          />
        )}
        {open?.kind === 'deleteRow' && (
          <ConfirmDeleteDialog
            count={1}
            name={config.rowName(open.row)}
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
        {open?.kind === 'import' && (
          <ImportWizard
            recordName={config.recordName}
            fields={importFields}
            onImport={(rows, columns) => config.import.run(rows, columns).finally(afterImport)}
            onDownload={(kind, rows) => window.api.files.saveCsv(`${config.fileName}-${kind}-${today()}.csv`, rows)}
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
        {open?.kind === 'edit' && (
          <RecordDialog
            title={`Edit ${titleCase(config.recordName)}`}
            fields={config.fields}
            page={context}
            initial={valuesOf(open.row)}
            onSave={(values) => save(() => config.update(open.row.id, values))}
            onClose={close}
          />
        )}
      </div>
      {state.stale && <RefreshPill onRefresh={state.reload} />}
      {opening && (
        <div className="absolute inset-0 flex items-center justify-center">
          <Spinner />
        </div>
      )}
    </div>
  );
}
