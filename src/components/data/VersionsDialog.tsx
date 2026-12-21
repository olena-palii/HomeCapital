import { useState } from 'react';
import { Download, History, RotateCcw, Trash2 } from 'lucide-react';
import { countOf, formatDateTime, formatSize } from '../../format/formatters';
import { AlertDialog, Button, Dialog, DialogBody, EmptyState, MessageBox, RowIconButton } from '../base';
import { ConfirmDeleteDialog } from './DeleteDialogs';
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

const header = 'font-overline px-3 py-2 whitespace-nowrap text-text-secondary';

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
  return (
    <Dialog title="Versions" size="wide" onClose={onClose}>
      <DialogBody>
        {versions.length === 0 ? (
          <EmptyState
            icon={History}
            text="No versions yet. A version is kept before and after each import."
            className="py-8"
          />
        ) : (
          <>
            <table aria-label="Versions" className="w-full border-collapse">
              <thead className="bg-surface-muted">
                <tr>
                  <th className={`${header} text-left`}>Date</th>
                  <th className={`${header} text-left`}>Source</th>
                  <th className={`${header} text-right`}>Count</th>
                  <th className={`${header} text-right`}>Size</th>
                  <th className={header}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {versions.map((version) => (
                  <tr key={version.id} className="border-t border-border">
                    <td className="font-numeric px-3 py-2 whitespace-nowrap text-text">
                      {formatDateTime(version.created_at)}
                    </td>
                    <td className="font-body px-3 py-2 text-text">{SOURCES[version.source]}</td>
                    <td className="font-body px-3 py-2 text-right whitespace-nowrap text-text">
                      {countOf(version.items, noun)}
                    </td>
                    <td className="font-numeric px-3 py-2 text-right whitespace-nowrap text-text">
                      {formatSize(version.size)}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex justify-end gap-1">
                        <RowIconButton icon={RotateCcw} label="Restore" onClick={() => setRestoring(version)} />
                        <RowIconButton icon={Download} label="Download JSON" onClick={() => onDownload(version.id)} />
                        <RowIconButton icon={Trash2} label="Delete" onClick={() => setDeleting(version)} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="font-body mt-3 text-right text-text-muted">Total size: {formatSize(totalSize)}</p>
          </>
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
