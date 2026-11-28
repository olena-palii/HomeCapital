import { Link2 } from 'lucide-react';
import { Button, CloseButton } from '../base';
import { RecordCard } from './FeeChooser';
import type { RecordChoice } from './FeeChooser';

export type ForSectionProps = {
  /** The record the fee is linked to, with its table in the singular as `caption`; `null` for none. */
  record: (RecordChoice & { caption?: string }) | null;
  /** Asks for the chooser of records. */
  onLink: () => void;
  /** Asks to unlink the record. */
  onRemove: () => void;
};

/**
 * The record a commission or a tax is for, in its details panel
 * ([user-interface.md 4.1](../../../docs/design/user-interface.md#fees)): the linked record as a card with a button
 * that unlinks it, or Link, which opens the chooser of records.
 */
export function ForSection({ record, onLink, onRemove }: ForSectionProps) {
  return (
    <section aria-label="For" className="flex flex-col gap-2 border-t border-border p-5">
      <h3 className="font-overline text-text-muted uppercase">For</h3>
      {record ? (
        <ul className="flex flex-col">
          <RecordCard
            record={record}
            caption={record.caption}
            action={<CloseButton size="sm" tooltip label="Unlink transaction" onClick={onRemove} />}
          />
        </ul>
      ) : (
        <>
          <p className="text-text-faint">No linked transaction</p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button variant="secondary" icon={Link2} onClick={onLink}>
              Link
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
