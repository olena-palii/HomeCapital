import { Pencil } from 'lucide-react';
import { StatusBadge, Tooltip } from '../base';

/** Who took a transaction out of Pending. */
export type ApprovalSource = 'manual' | 'auto';

const sourceNames: Record<ApprovalSource, string> = { manual: 'Manual', auto: 'Automatic' };

const editedHint = 'The record was edited after the approval';

/**
 * Who approved a transaction, and whether the user edited its record after it: a pencil in a cell of a table, the
 * badge Edited in the details.
 */
export function ApprovalSourceLabel({
  source,
  edited,
  compact,
}: {
  source: ApprovalSource;
  edited: boolean;
  /** For a cell of a table. */
  compact?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span>{sourceNames[source]}</span>
      {edited &&
        (compact ? (
          <Tooltip content={editedHint}>
            <Pencil className="size-3.5 shrink-0 text-text-secondary" role="img" aria-label="Edited" />
          </Tooltip>
        ) : (
          <StatusBadge kind="warning" variant="soft" icon={Pencil} label="Edited" tooltip={[editedHint]} />
        ))}
    </span>
  );
}
