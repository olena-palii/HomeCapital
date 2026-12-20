import { Link2 } from 'lucide-react';
import { Button, CloseButton } from '../base';
import { RecordCard } from './FeeChooser';
import type { RecordChoice } from './FeeChooser';

export type ForSectionProps = {
  record: (RecordChoice & { caption?: string }) | null;
  onLink: () => void;
  onRemove: () => void;
  title?: string;
  fixed?: boolean;
};

export function ForSection({ record, onLink, onRemove, title = 'For', fixed = false }: ForSectionProps) {
  return (
    <section aria-label={title} className="flex flex-col gap-2 border-t border-border p-5">
      <h3 className="font-overline text-text-muted uppercase">{title}</h3>
      {record ? (
        <ul className="flex flex-col">
          <RecordCard
            record={record}
            caption={record.caption}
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
