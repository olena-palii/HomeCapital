import { Inbox } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { classes } from '../../styles/classes';

export type EmptyStateProps = {
  text: string;
  /** Default `Inbox`. */
  icon?: LucideIcon;
  /** Muted (default): a `text-faint` icon and `text-muted` text. Danger, for an error: both in `danger`. */
  tone?: 'muted' | 'danger';
  /** Layout only. */
  className?: string;
};

const tones = {
  muted: { icon: 'text-text-faint', text: 'text-text-muted' },
  danger: { icon: 'text-danger', text: 'text-danger' },
};

/** Centered icon and text for an area with no content. */
export function EmptyState({ text, icon: Icon = Inbox, tone = 'muted', className }: EmptyStateProps) {
  return (
    <div className={classes('flex flex-col items-center justify-center gap-2', className)}>
      <Icon className={classes('size-6', tones[tone].icon)} aria-hidden />
      <p className={classes('font-body', tones[tone].text)}>{text}</p>
    </div>
  );
}
