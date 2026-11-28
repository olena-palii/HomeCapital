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
  /** The name of the section: what the record is for, "Tax For" or "Refund For"; "For" by default. */
  title?: string;
  /**
   * True when the link is not changed here: it follows another record, as the record of a linked refund follows its
   * original. The section then has no Link and no button that unlinks.
   */
  fixed?: boolean;
};

/**
 * The record another record is for, in its details panel
 * ([user-interface.md 4.1](../../../docs/design/user-interface.md#fees)): the record a commission or a tax was
 * charged on, or the record a refund gives back. The linked record is a card with a button that unlinks it;
 * without one the section has Link, which opens the chooser of records.
 */
export function ForSection({ record, onLink, onRemove, title = 'For', fixed = false }: ForSectionProps) {
  return (
    <section aria-label={title} className="flex flex-col gap-2 border-t border-border p-5">
      <h3 className="font-overline text-text-muted uppercase">{title}</h3>
      {record ? (
        <ul className="flex flex-col">
          <RecordCard
            record={record}
            caption={record.caption}
            // The button that unlinks stands in the corner, where a panel and a dialog have theirs.
            corner={fixed ? undefined : <CloseButton size="sm" tooltip label="Unlink transaction" onClick={onRemove} />}
          />
        </ul>
      ) : (
        <>
          <p className="text-text-faint">No linked transaction</p>
          {!fixed && (
            <div className="flex flex-wrap gap-2 pt-1">
              <Button variant="secondary" icon={Link2} onClick={onLink}>
                Link
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
