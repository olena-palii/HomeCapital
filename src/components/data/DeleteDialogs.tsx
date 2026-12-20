import { Trash2, TriangleAlert } from 'lucide-react';
import { countOf } from '../../format/formatters';
import { AlertDialog, Button, MessageBox } from '../base';
import { useSave } from './useSave';

export type ConfirmDeleteDialogProps = {
  count: number;
  name?: string;
  note?: string | null;
  onDelete: () => Promise<string | null>;
  onClose: () => void;
};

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
  recordName: string;
  names: string[];
  reasons: string[];
  onClose: () => void;
};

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
