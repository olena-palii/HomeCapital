import { Trash2, TriangleAlert } from 'lucide-react';
import { countOf } from '../../format/formatters';
import { AlertDialog, Button, MessageBox } from '../base';
import { useSave } from './useSave';

export type ConfirmDeleteDialogProps = {
  /** Number of selected records. */
  count: number;
  /** The record when one row is deleted by its own Delete button, as Cannot Delete names it. */
  name?: string;
  /** What else the deletion does, after the question: the fees of the records stay. */
  note?: string | null;
  /** Resolves to an error message, or `null` when done; the caller then closes the dialog. */
  onDelete: () => Promise<string | null>;
  onClose: () => void;
};

/** Confirm Deletion of [user-interface.md 4.4](../../../docs/design/user-interface.md#confirm-deletion). */
export function ConfirmDeleteDialog({ count, name, note, onDelete, onClose }: ConfirmDeleteDialogProps) {
  const { saving, message, save } = useSave(async () => {
    const error = await onDelete();
    return error === null ? null : { fields: {}, message: error };
  });
  return (
    <AlertDialog
      tone="danger"
      icon={Trash2}
      title="Confirm Deletion"
      onClose={onClose}
      busy={saving}
      actions={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => void save()} disabled={saving}>
            {saving ? 'Deleting...' : 'Delete'}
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
        Are you sure you want to delete <strong>{name ?? countOf(count, 'selected record')}</strong>? This action cannot
        be undone.
      </p>
      {note && <p>{note}</p>}
    </AlertDialog>
  );
}

export type CannotDeleteDialogProps = {
  /** Singular noun, for example "category". */
  recordName: string;
  /** Names of the records that were kept, all of them. */
  names: string[];
  /** The different reasons the backend gave, each a paragraph; line breaks are kept. */
  reasons: string[];
  onClose: () => void;
};

/** Cannot Delete of [user-interface.md 4.4](../../../docs/design/user-interface.md#cannot-delete). */
export function CannotDeleteDialog({ recordName, names, reasons, onClose }: CannotDeleteDialogProps) {
  return (
    <AlertDialog
      tone="warning"
      icon={TriangleAlert}
      title="Cannot Delete"
      onClose={onClose}
      actions={
        <Button variant="primary" onClick={onClose}>
          OK
        </Button>
      }
    >
      <p>
        <strong>Cannot delete {countOf(names.length, recordName)}:</strong> {names.join(', ')}.
      </p>
      {reasons.map((reason) => (
        <p key={reason} className="whitespace-pre-line">
          {reason}
        </p>
      ))}
    </AlertDialog>
  );
}
