import type { ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import { AlertDialog, Button, MessageBox } from '../base';
import { useSave } from './useSave';

export type ResyncDialogProps = {
  /** What is synced again: "Resync Prices". */
  title: string;
  /** Resyncs; resolves to why it was refused, or to `null` when done, and the caller then closes the dialog. */
  onResync: () => Promise<string | null>;
  onClose: () => void;
  /** What will be deleted and downloaded again. */
  children: ReactNode;
};

/**
 * Resync of [user-interface.md 4.4](../../../docs/design/user-interface.md#resync): the confirmation of deleting
 * stored data and downloading it again. It is rendered only while it is open, so a refusal of one opening is not
 * shown in the next.
 */
export function ResyncDialog({ title, onResync, onClose, children }: ResyncDialogProps) {
  const { saving, message, save } = useSave(async () => {
    const error = await onResync();
    return error === null ? null : { fields: {}, message: error };
  });
  return (
    <AlertDialog
      tone="danger"
      icon={RefreshCw}
      title={title}
      onClose={onClose}
      busy={saving}
      actions={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => void save()} disabled={saving}>
            {saving ? 'Saving...' : 'Resync'}
          </Button>
        </>
      }
    >
      {message && (
        <MessageBox kind="error" className="mb-2">
          {message}
        </MessageBox>
      )}
      {children}
    </AlertDialog>
  );
}
