import { useState } from 'react';
import { Download, RotateCcw, Trash2 } from 'lucide-react';
import { countOf, formatDateTime, formatSize } from '../../format/formatters';
import { AlertDialog, Button, Dialog, DialogBody, MessageBox, RowIconButton, Tooltip } from '../base';
import { DataTable } from './DataTable';
import { ConfirmDeleteDialog } from './DeleteDialogs';
import type { Column } from './types';
import { useSave } from './useSave';

export type VersionRow = {
  id: number;
  created_at: number;
  source: 'manual' | 'mcp';
  items: number;
  size: number;
};

export type VersionsDialogProps = {
  noun: string;
  versions: VersionRow[];
  totalSize: number;
  onRestore: (id: number) => Promise<string | null>;
  onDownload: (id: number) => void;
  onDelete: (id: number) => Promise<string | null>;
  onClose: () => void;
};

const SOURCES: Record<VersionRow['source'], string> = { manual: 'Manual', mcp: 'Claude' };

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
  onClose,
}: VersionsDialogProps) {
  const [restoring, setRestoring] = useState<VersionRow | null>(null);
  const [deleting, setDeleting] = useState<VersionRow | null>(null);
  const columns: Column<VersionRow>[] = [
    { id: 'created_at', header: 'Date', kind: 'date', render: (row) => formatDateTime(row.created_at) },
    { id: 'source', header: 'Source', kind: 'text', value: (row) => SOURCES[row.source] },
    { id: 'items', header: 'Count', kind: 'text', value: (row) => countOf(row.items, noun) },
    { id: 'size', header: 'Size', kind: 'amount', render: (row) => formatSize(row.size) },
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
    <Dialog title="Versions" size="wide" onClose={onClose}>
      <DialogBody>
        <DataTable
          label="Versions"
          columns={columns}
          rows={versions}
          onSortChange={() => undefined}
          total={versions.length}
        />
        {versions.length > 0 && (
          <p className="font-body mt-3 text-right text-text-muted">Total size: {formatSize(totalSize)}</p>
        )}
      </DialogBody>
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
