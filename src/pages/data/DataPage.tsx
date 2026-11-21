import { useState } from 'react';
import { CircleAlert, Download, Plus, SquarePen, Trash2, Upload } from 'lucide-react';
import { AlertDialog, Button, RefreshPill } from '../../components/base';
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
import type { SaveErrors } from '../../components/data';
import type { BatchDeleteResult, Result } from '@services';
import { useDataPage } from './useDataPage';
import type { DataPageConfig } from './useDataPage';

export type DataPageProps<TRow extends { id: number }, TFilter extends object, TValues> = {
  config: DataPageConfig<TRow, TFilter, TValues>;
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
  | { kind: 'kept'; names: string[]; reasons: string[] }
  | { kind: 'exportFailed'; message: string }
  | { kind: 'import' }
  | null;

/** "category" as a title word: "Category". */
const titleCase = (noun: string) => noun.charAt(0).toUpperCase() + noun.slice(1);

/** A page of the Data tab: title, toolbar, table, and pagination (user-interface.md 4.1). */
export function DataPage<TRow extends { id: number }, TFilter extends object, TValues>({
  config,
}: DataPageProps<TRow, TFilter, TValues>) {
  const state = useDataPage(config);
  const [open, setOpen] = useState<OpenDialog<TRow>>(null);
  const close = () => setOpen(null);
  const defaults = Object.fromEntries(config.fields.map((field) => [field.id, field.defaultValue])) as TValues;
  /** The values of the fields in a row. */
  const valuesOf = (row: TRow) =>
    Object.fromEntries(config.fields.map((field) => [field.id, row[field.id as keyof TRow]])) as TValues;

  /**
   * Writes; when it worked, closes the dialog and loads the rows again, otherwise gives the errors to show.
   * @param clearSelection - true for a write to the selected records, which ends the selection.
   */
  const save = async (write: () => Promise<Result<unknown>>, clearSelection = false): Promise<SaveErrors | null> => {
    const errors = await saveErrors(write);
    if (errors) return errors;
    close();
    if (clearSelection) state.setSelection(noSelection);
    state.reload();
    return null;
  };

  /** The wizard's fields: the required, then the optional ones, with the labels of the dialog fields. */
  const importFields = [
    ...config.import.required.map((key) => ({ key, required: true })),
    ...config.import.optional.map((key) => ({ key, required: false })),
  ].map(({ key, required }) => ({
    key,
    required,
    label: config.fields.find((field) => field.id === key)?.label ?? key,
  }));

  const shownColumns = config.columns.filter((column) => !state.hidden.includes(column.id));

  /** Exports every matching record with the shown columns, headed as the table heads them, and saves the file. */
  const exportCsv = async () => {
    const fail = (message: string) => setOpen({ kind: 'exportFailed', message });
    try {
      const exported = await config.export(
        state.matching,
        shownColumns.map((column) => column.id),
      );
      if (!exported.ok) return fail(messageOf(exported.issues));
      const [, ...rows] = exported.data;
      const header = shownColumns.map((column) => column.header);
      const saved = await window.api.files.saveCsv(`${config.fileName}-${today()}.csv`, [header, ...rows]);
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
    state.reload();
  };

  /** Deletes the selection; when some records were kept, Cannot Delete names them. */
  const remove = async () => {
    let kept: BatchDeleteResult<TRow>['errors'] = [];
    const errors = await save(async () => {
      const result = await config.batchDelete(state.selected());
      if (result.ok) kept = result.data.errors;
      return result;
    }, true);
    if (errors) return errors.message;
    if (kept.length > 0) {
      const reasons = [...new Set(kept.map((error) => error.message))];
      setOpen({ kind: 'kept', names: kept.map((error) => config.rowName(error.row)), reasons });
    }
    return null;
  };

  return (
    // At least as tall as the working area, so the refresh pill sits at its bottom on a short page too.
    <div className="flex min-h-full flex-col">
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <h1 className="font-title text-text">{config.title}</h1>
          <div className="flex items-center gap-2">
            <Button variant="primary" icon={Plus} onClick={() => setOpen({ kind: 'add' })}>
              Add
            </Button>
            <Button variant="secondary" icon={Upload} onClick={() => setOpen({ kind: 'import' })}>
              Import CSV
            </Button>
            <Button
              variant="secondary"
              icon={Download}
              onClick={() => void exportCsv()}
              // Nothing to export: no matching records, or no column shown.
              disabled={state.total === 0 || shownColumns.length === 0}
            >
              Export CSV
            </Button>
          </div>
        </div>
        <DataToolbar
          toolbar={{
            search: state.search,
            onSearchChange: state.setSearch,
            columns: { all: config.columns, hidden: state.hidden, onChange: state.setHidden },
            filters: {
              content: config.filters.render(state.filters, state.setFilters),
              changed: state.filtersChanged,
              onReset: state.resetFilters,
            },
          }}
          selectionToolbar={{
            selection: state.selection,
            total: state.total,
            onChange: state.setSelection,
            actions: (
              <>
                {config.bulk && (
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
        <DataTable
          label={config.title}
          columns={config.columns}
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
        />
        <Pagination
          page={state.page}
          pageSize={state.pageSize}
          total={state.total}
          onPageChange={state.setPage}
          onPageSizeChange={state.setPageSize}
        />
        {open?.kind === 'add' && (
          <RecordDialog
            title={`Add ${titleCase(config.recordName)}`}
            fields={config.fields}
            initial={defaults}
            onSave={(values) => save(() => config.create(values))}
            onClose={close}
          />
        )}
        {open?.kind === 'bulk' && config.bulk && (
          <BulkUpdateDialog
            count={selectedCount(state.selection, state.total)}
            fields={config.fields}
            bulk={config.bulk}
            onSave={(patch) => save(() => config.batchUpdate(state.selected(), patch), true)}
            onClose={close}
          />
        )}
        {open?.kind === 'delete' && (
          <ConfirmDeleteDialog count={selectedCount(state.selection, state.total)} onDelete={remove} onClose={close} />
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
            initial={valuesOf(open.row)}
            onSave={(values) => save(() => config.update(open.row.id, values))}
            onClose={close}
          />
        )}
      </div>
      {state.stale && <RefreshPill onRefresh={state.reload} />}
    </div>
  );
}
