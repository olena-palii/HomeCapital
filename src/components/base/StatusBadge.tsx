import type { LucideIcon } from 'lucide-react';
import { classes, focusRing } from '../../styles/classes';
import type { MessageKind } from './MessageBox';
import { Tooltip } from './Tooltip';

export type StatusKind = MessageKind | 'neutral';

export type StatusBadgeProps = {
  kind: StatusKind;
  icon: LucideIcon;
  /** The visible text; the accessible name of a clickable badge. */
  label: string;
  /** Lines of the tooltip, shown one under another; no tooltip without it. */
  tooltip?: readonly string[];
  /** Turns the icon, for a process that runs. */
  spinning?: boolean;
  /** Makes the badge a button. */
  onClick?: () => void;
  /** Layout only. */
  className?: string;
};

/** Solid colors of each kind, and a darker hover for a clickable badge ([user-interface.md 2](../../../docs/design/user-interface.md#2-components)). */
const looks: Record<StatusKind, { badge: string; hover: string }> = {
  success: { badge: 'bg-success text-on-primary', hover: 'hover:bg-success-text' },
  warning: { badge: 'bg-warning-light text-warning-text', hover: 'hover:bg-warning-medium' },
  error: { badge: 'bg-danger text-on-primary', hover: 'hover:bg-danger-strong' },
  neutral: { badge: 'bg-border-strong text-text', hover: 'hover:bg-border-hover' },
};

/** A pill that names a status in its color, with an icon ([user-interface.md 2](../../../docs/design/user-interface.md#2-components)). */
export function StatusBadge({ kind, icon: Icon, label, tooltip, spinning, onClick, className }: StatusBadgeProps) {
  const look = classes(
    'font-caption inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 font-medium',
    looks[kind].badge,
    className,
  );
  const content = (
    <>
      <Icon className={classes('size-3.5', spinning && 'animate-spin')} strokeWidth={2.25} aria-hidden />
      {label}
    </>
  );
  return (
    <Tooltip
      disabled={!tooltip}
      content={tooltip?.map((line) => (
        <span key={line} className="block">
          {line}
        </span>
      ))}
    >
      {onClick ? (
        <button
          type="button"
          onClick={onClick}
          className={classes(look, 'cursor-pointer', looks[kind].hover, focusRing)}
        >
          {content}
        </button>
      ) : (
        <span className={look}>{content}</span>
      )}
    </Tooltip>
  );
}
