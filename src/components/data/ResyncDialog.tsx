import type { ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import { AlertDialog, Button, MessageBox } from '../base';
import { useSave } from './useSave';

export type ResyncDialogProps = {
  title: string;
  onResync: () => Promise<string | null>;
  onClose: () => void;
  children: ReactNode;
};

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
