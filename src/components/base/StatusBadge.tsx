import type { LucideIcon } from 'lucide-react';
import { classes, focusRing } from '../../styles/classes';
import type { MessageKind } from './MessageBox';
import { Tooltip } from './Tooltip';

export type StatusKind = MessageKind | 'neutral';
export type StatusVariant = 'solid' | 'soft' | 'ghost' | 'dot';

export type StatusBadgeProps = {
  kind: StatusKind;
  icon: LucideIcon;
  /** The visible text; the accessible name of a clickable or compact badge. */
  label: string;
  /** `solid` pill (default), `soft` tinted pill with border, `ghost` quiet icon pill, or `dot` inline indicator (table cells). */
  variant?: StatusVariant;
  /** Lines of the tooltip, shown one under another; no tooltip without it. */
  tooltip?: readonly string[];
  /** Turns the icon, for a process that runs. */
  spinning?: boolean;
  /** Makes the badge a button. */
  onClick?: () => void;
  /** A 28px circle with only the icon, for little room; the label stays its accessible name. */
  compact?: boolean;
  /** Layout only. */
  className?: string;
};

/** Solid colors of each kind, and a darker hover for a clickable badge ([user-interface.md 2](../../../docs/design/user-interface.md#2-components)). */
const solidLooks: Record<StatusKind, { badge: string; hover: string }> = {
  success: { badge: 'bg-success text-on-primary', hover: 'hover:bg-success-text' },
  warning: { badge: 'bg-warning-light text-warning-text', hover: 'hover:bg-warning-medium' },
  error: { badge: 'bg-danger text-on-primary', hover: 'hover:bg-danger-strong' },
  neutral: { badge: 'bg-border-strong text-text', hover: 'hover:bg-border-hover' },
};

/** Soft tinted colors with a 1px border for calm alert pills. */
const softLooks: Record<StatusKind, { badge: string; hover: string }> = {
  success: {
    badge: 'border border-success-border bg-success-soft text-success-text',
    hover: 'hover:bg-success-border',
  },
  warning: {
    badge: 'border border-warning-border bg-warning-soft text-warning-text',
    hover: 'hover:bg-warning-border',
  },
  error: { badge: 'border border-danger-border bg-danger-soft text-danger-text', hover: 'hover:bg-danger-border' },
  neutral: { badge: 'border border-border-strong bg-surface-subtle text-text', hover: 'hover:bg-border' },
};

/** Icon colors for the quiet `ghost` pill variant; neutral inherits the muted label color. */
const ghostIcons: Record<StatusKind, string> = {
  success: 'text-success',
  warning: 'text-warning',
  error: 'text-danger',
  neutral: '',
};

/** Halo and dot colors for the inline `dot` variant used in table columns. */
const dotLooks: Record<StatusKind, { halo: string; dot: string }> = {
  success: { halo: 'bg-success-soft', dot: 'bg-success' },
  warning: { halo: 'bg-warning-soft', dot: 'bg-warning-medium' },
  error: { halo: 'bg-danger-soft', dot: 'bg-danger' },
  neutral: { halo: 'bg-surface-subtle', dot: 'bg-border-strong' },
};

/** A pill or dot+label indicator that names a status in its color ([user-interface.md 2](../../../docs/design/user-interface.md#2-components)). */
export function StatusBadge({
  kind,
  icon: Icon,
  label,
  variant = 'solid',
  tooltip,
  spinning,
  onClick,
  compact,
  className,
}: StatusBadgeProps) {
  const tooltipContent = tooltip?.map((line) => (
    <span key={line} className="block">
      {line}
    </span>
  ));

  if (variant === 'dot') {
    const dotContent = (
      <>
        {spinning ? (
          <Icon className="size-3.5 shrink-0 animate-spin" strokeWidth={2} aria-hidden />
        ) : (
          <span
            aria-hidden
            className={classes(
              'inline-flex size-3.5 shrink-0 items-center justify-center rounded-full',
              dotLooks[kind].halo,
            )}
          >
            <span className={classes('size-1.5 rounded-full', dotLooks[kind].dot)} />
          </span>
        )}
        {label}
      </>
    );
    const dotClass = classes(
      'font-caption inline-flex shrink-0 items-center gap-1.5 font-medium whitespace-nowrap text-text-muted',
      className,
    );
    return (
      <Tooltip disabled={!tooltip} content={tooltipContent}>
        {onClick ? (
          <button type="button" onClick={onClick} className={classes(dotClass, 'cursor-pointer rounded-sm', focusRing)}>
            {dotContent}
          </button>
        ) : (
          <span className={dotClass}>{dotContent}</span>
        )}
      </Tooltip>
    );
  }

  const pillLook =
    variant === 'ghost'
      ? { badge: 'text-text-muted', hover: 'hover:bg-surface-subtle hover:text-text' }
      : variant === 'soft'
        ? softLooks[kind]
        : solidLooks[kind];
  const look = classes(
    'font-caption inline-flex h-7 shrink-0 items-center rounded-full font-medium whitespace-nowrap',
    compact ? 'w-7 justify-center' : variant === 'ghost' ? 'gap-1.5 px-2' : 'gap-1.5 px-2.5',
    pillLook.badge,
    className,
  );
  const content = (
    <>
      <Icon
        className={classes('size-3.5 shrink-0', spinning && 'animate-spin', variant === 'ghost' && ghostIcons[kind])}
        strokeWidth={variant === 'ghost' ? 2.1 : 2.25}
        aria-hidden
      />
      {compact ? onClick && <span className="sr-only">{label}</span> : label}
    </>
  );
  return (
    <Tooltip disabled={!tooltip} content={tooltipContent}>
      {onClick ? (
        <button type="button" onClick={onClick} className={classes(look, 'cursor-pointer', pillLook.hover, focusRing)}>
          {content}
        </button>
      ) : (
        <span className={look} role={compact ? 'img' : undefined} aria-label={compact ? label : undefined}>
          {content}
        </span>
      )}
    </Tooltip>
  );
}
