import type { ReactNode } from 'react';
import { Unlink2 } from 'lucide-react';
import { AlertDialog, Button, MessageBox } from '../../components/base';
import { useSave } from '../../components/data';

export type UnlinkDialogProps = {
  /** "Remove Fee" or "Unlink Transaction". */
  title: string;
  /** The text of the button that does it: "Remove" or "Unlink". */
  action: string;
  /** Unlinks; resolves to why it failed, or to `null` when done, and the caller then stops rendering the dialog. */
  onUnlink: () => Promise<string | null>;
  onClose: () => void;
  /** The question. */
  children: ReactNode;
};

/**
 * The confirmation of unlinking a fee and a record (user-interface.md 4.1, Fees): a warning with the question,
 * Cancel, and the danger button. It is rendered only while it is open, so a failure of one opening is not shown in
 * the next.
 */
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
