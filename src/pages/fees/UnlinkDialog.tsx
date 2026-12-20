import type { ReactNode } from 'react';
import { Unlink2 } from 'lucide-react';
import { AlertDialog, Button, MessageBox } from '../../components/base';
import { useSave } from '../../components/data';

export type UnlinkDialogProps = {
  title: string;
  action: string;
  onUnlink: () => Promise<string | null>;
  onClose: () => void;
  children: ReactNode;
};

export function UnlinkDialog({ title, action, onUnlink, onClose, children }: UnlinkDialogProps) {
  const { saving, message, save } = useSave(async () => {
    const error = await onUnlink();
    return error === null ? null : { fields: {}, message: error };
  });
  return (
    <AlertDialog
      tone="warning"
      icon={Unlink2}
      title={title}
      onClose={onClose}
      busy={saving}
      actions={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => void save()} disabled={saving}>
            {saving ? 'Saving...' : action}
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
