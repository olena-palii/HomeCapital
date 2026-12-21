import { useState } from 'react';
import { CircleAlert, CircleCheck, Download, RotateCcw, Trash2 } from 'lucide-react';
import { classes } from '../../styles/classes';
import { countOf, formatDateTime, formatSize } from '../../format/formatters';
import { AlertDialog, Button, Dialog, DialogFooter, MessageBox, RowIconButton, SearchField, Tooltip } from '../base';
import { DataTable } from './DataTable';
import { ConfirmDeleteDialog } from './DeleteDialogs';
import type { Column } from './types';
import { useSave } from './useSave';

export type VersionRow = {
  id: number;
  created_at: number;
  source: 'edits' | 'saved' | 'import' | 'restore' | 'mcp';
  items: number;
  size: number;
  current: boolean;
};

export type VersionsDialogProps = {
  noun: string;
  versions: VersionRow[];
  totalSize: number;
  onRestore: (id: number) => Promise<string | null>;
  onDownload: (id: number) => void;
  onDelete: (id: number) => Promise<string | null>;
  onSave: () => Promise<string | null>;
  onClose: () => void;
};

const SOURCES: Record<VersionRow['source'], string> = {
  edits: 'Edits',
  saved: 'Saved',
  import: 'Import',
  restore: 'Restore',
  mcp: 'MCP',
};

type RestoreDialogProps = {
  version: VersionRow;
  noun: string;
  onRestore: () => Promise<string | null>;
  onClose: () => void;
};

function RestoreDialog({ version, noun, onRestore, onClose }: RestoreDialogProps) {
  const { saving, message, save } = useSave(async () => {
    const error = await onRestore();
    if (error === null) onClose();
    return error === null ? null : { fields: {}, message: error };
  });
  return (
    <AlertDialog
      tone="warning"
      icon={RotateCcw}
      title="Restore Version"
      onClose={onClose}
      busy={saving}
      actions={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void save()} disabled={saving}>
            {saving ? 'Restoring...' : 'Restore'}
          </Button>
        </>
      }
    >
      {message && (
        <MessageBox kind="error" className="mb-2">
          {message}
        </MessageBox>
      )}
      <p>
        Restore the {noun}s of <strong>{formatDateTime(version.created_at)}</strong>? The current {noun}s are kept as a
        new version first.
      </p>
    </AlertDialog>
  );
}

export function VersionsDialog({
  noun,
  versions,
  totalSize,
  onRestore,
  onDownload,
  onDelete,
  onSave,
  onClose,
}: VersionsDialogProps) {
  const saving = useSave(async () => {
    const error = await onSave();
    return error === null ? null : { fields: {}, message: error };
  });
  const newestIsCurrent = versions[0]?.current ?? false;
  const [restoring, setRestoring] = useState<VersionRow | null>(null);
  const [deleting, setDeleting] = useState<VersionRow | null>(null);
  const [search, setSearch] = useState('');
  const needle = search.trim().toLowerCase();
  const shown = versions.filter((row) =>
    `${formatDateTime(row.created_at)} ${SOURCES[row.source]}`.toLowerCase().includes(needle),
  );
  const columns: Column<VersionRow>[] = [
    { id: 'created_at', header: 'Date', kind: 'date', render: (row) => formatDateTime(row.created_at) },
    { id: 'source', header: 'Source', kind: 'text', value: (row) => SOURCES[row.source] },
    {
      id: 'items',
      header: 'Count',
      kind: 'text',
      render: (row) => {
        const match = row.current ? `Same as the current ${noun}s` : `Differs from the current ${noun}s`;
        const Icon = row.current ? CircleCheck : CircleAlert;
        return (
          <span className="inline-flex items-center gap-1.5">
            {countOf(row.items, noun)}
            <Tooltip content={match}>
              <span
                role="img"
                aria-label={match}
                className={classes('inline-flex', row.current ? 'text-success' : 'text-warning')}
              >
                <Icon className="size-4" aria-hidden />
              </span>
            </Tooltip>
          </span>
        );
      },
    },
    { id: 'size', header: 'Size', kind: 'amount', minWidth: '', render: (row) => formatSize(row.size) },
    {
      id: 'actions',
      header: 'Actions',
      headerHidden: true,
      kind: 'buttons',
      render: (row) => (
        <div className="flex gap-1">
          <Tooltip content="Restore">
            <RowIconButton icon={RotateCcw} label="Restore" onClick={() => setRestoring(row)} />
          </Tooltip>
          <Tooltip content="Download JSON">
            <RowIconButton icon={Download} label="Download JSON" onClick={() => onDownload(row.id)} />
          </Tooltip>
          <Tooltip content="Delete">
            <RowIconButton icon={Trash2} label="Delete" onClick={() => setDeleting(row)} />
          </Tooltip>
        </div>
      ),
    },
  ];
  return (
    <Dialog title="Versions" size="wide" onClose={onClose} busy={saving.saving}>
      <div className="flex min-h-0 flex-col px-6 py-4">
        {saving.message && (
          <MessageBox kind="error" className="mb-3 shrink-0">
            {saving.message}
          </MessageBox>
        )}
        <div className="mb-3 flex shrink-0 items-center justify-between gap-4">
          <SearchField value={search} onChange={setSearch} className="w-64" />
          {versions.length > 0 && <p className="font-body text-text-muted">Total size: {formatSize(totalSize)}</p>}
        </div>
        <div className="min-h-0 overflow-y-auto">
          <DataTable
            label="Versions"
            columns={columns}
            rows={shown}
            onSortChange={() => undefined}
            total={shown.length}
            onClearFilters={search === '' ? undefined : () => setSearch('')}
          />
        </div>
      </div>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose} disabled={saving.saving}>
          Cancel
        </Button>
        <Button variant="primary" onClick={() => void saving.save()} disabled={saving.saving || newestIsCurrent}>
          {saving.saving ? 'Saving...' : 'Save Version'}
        </Button>
      </DialogFooter>
      {restoring && (
        <RestoreDialog
          version={restoring}
          noun={noun}
          onRestore={() => onRestore(restoring.id)}
          onClose={() => setRestoring(null)}
        />
      )}
      {deleting && (
        <ConfirmDeleteDialog
          count={1}
          name={`the version of ${formatDateTime(deleting.created_at)}`}
          onDelete={async () => {
            const error = await onDelete(deleting.id);
            if (error === null) setDeleting(null);
            return error;
          }}
          onClose={() => setDeleting(null)}
        />
      )}
    </Dialog>
  );
}
