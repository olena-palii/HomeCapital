import { Inbox } from 'lucide-react';
import { classes } from '../../styles/classes';

export type EmptyStateProps = {
  text: string;
  /** Layout only. */
  className?: string;
};

/** Centered `Inbox` icon and text for an area with no content. */
export function EmptyState({ text, className }: EmptyStateProps) {
  return (
    <div className={classes('flex flex-col items-center justify-center gap-2', className)}>
      <Inbox className="size-6 text-text-faint" aria-hidden />
      <p className="font-body text-text-muted">{text}</p>
    </div>
  );
}
