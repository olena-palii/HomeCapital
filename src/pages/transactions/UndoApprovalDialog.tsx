import { Undo2 } from 'lucide-react';
import type { UndoApprovalCounts } from '@services';
import { AlertDialog, Button, MessageBox } from '../../components/base';
import { useSave } from '../../components/data';
import { countOf, formatNumber } from '../../format/formatters';
import { recordCounts } from './links';

export type UndoApprovalDialogProps = {
  /** What the undo does. */
  counts: UndoApprovalCounts;
  /** The undo of one transaction, from its details. */
  one: boolean;
  /** Resolves to an error message, or `null` when done; the caller then closes the dialog. */
  onUndo: () => Promise<string | null>;
  onClose: () => void;
};

/** What an undo deletes and restores, and what stays, a line each; a line of nothing is left out. */
function linesOf({ restored, linked, changed, kept, manual, records }: UndoApprovalCounts): string[] {
  const deleted = recordCounts(records);
  return [
    ...(deleted ? [`Deletes ${deleted}.`] : []),
    ...(restored > 0
      ? [`Restores ${formatNumber(restored, 0)} ignored ${restored === 1 ? 'transaction' : 'transactions'}.`]
      : []),
    ...(linked > 0
      ? [`Also undoes ${formatNumber(linked, 0)} linked ${linked === 1 ? 'transaction' : 'transactions'}.`]
      : []),
    ...(changed > 0
      ? [
          changed === 1
            ? 'A record was changed after the approval. The changes are lost.'
            : `${formatNumber(changed, 0)} records were changed after the approval. The changes are lost.`,
        ]
      : []),
    ...(kept > 0 ? [`${countOf(kept, 'transaction')} with changed records ${kept === 1 ? 'stays' : 'stay'}.`] : []),
    ...(manual > 0
      ? [`${countOf(manual, 'transaction')} with records made by hand ${manual === 1 ? 'stays' : 'stay'}.`]
      : []),
  ];
}

/** Asks before an undo of approvals (user-interface.md 5.22). */
export function UndoApprovalDialog({ counts, one, onUndo, onClose }: UndoApprovalDialogProps) {
  const { saving, message, save } = useSave(async () => {
    const error = await onUndo();
    return error === null ? null : { fields: {}, message: error };
  });
  return (
    <AlertDialog
      tone="warning"
      icon={Undo2}
      title={one ? 'Undo approval?' : `Undo ${countOf(counts.undone, 'approval')}?`}
      onClose={onClose}
      busy={saving}
      actions={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => void save()} disabled={saving}>
            {saving ? 'Undoing...' : 'Undo'}
          </Button>
        </>
      }
    >
      {message && (
        <MessageBox kind="error" className="mb-2">
          {message}
        </MessageBox>
      )}
      {linesOf(counts).map((line) => (
        <p key={line}>{line}</p>
      ))}
    </AlertDialog>
  );
}
