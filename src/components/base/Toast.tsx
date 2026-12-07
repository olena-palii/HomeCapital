import { useEffect } from 'react';
import type { LucideIcon } from 'lucide-react';
import { classes } from '../../styles/classes';
import { CloseButton } from './CloseButton';
import { TextButton } from './TextButton';

export type ToastTone = 'success' | 'warning' | 'neutral';
export type ToastPosition = 'top-right' | 'bottom-center';

export type ToastProps = {
  message: string;
  tone?: ToastTone;
  icon?: LucideIcon;
  /** Optional inline link action, such as "Open" to jump to the affected record. */
  action?: { label: string; onClick: () => void };
  /** Auto-dismiss delay in ms; pass `0` to keep open until dismissed. Defaults to 6000. */
  durationMs?: number;
  /** Where the toast anchors in the window; defaults to `top-right` so it stays in view beside the details panel. */
  position?: ToastPosition;
  onClose: () => void;
  /** Layout only. */
  className?: string;
};

const positionClasses: Record<ToastPosition, string> = {
  'top-right': 'top-16 right-5',
  'bottom-center': 'bottom-6 left-1/2 -translate-x-1/2',
};

const iconColors: Record<ToastTone, string> = {
  success: 'text-success',
  warning: 'text-warning',
  neutral: 'text-text-muted',
};

/** Transient notification anchored in the window, with an optional action link and close button. */
export function Toast({
  message,
  tone = 'neutral',
  icon: Icon,
  action,
  durationMs = 6000,
  position = 'top-right',
  onClose,
  className,
}: ToastProps) {
  useEffect(() => {
    if (durationMs <= 0) return;
    const timer = setTimeout(onClose, durationMs);
    return () => clearTimeout(timer);
  }, [durationMs, message, onClose]);

  return (
    <div
      role="status"
      aria-live="polite"
      className={classes(
        'fixed z-40 flex items-center gap-3 rounded-lg border border-border-strong bg-surface-elevated py-2.5 pr-2.5 pl-4 shadow-lg',
        positionClasses[position],
        className,
      )}
    >
      {Icon && <Icon className={classes('size-4 shrink-0', iconColors[tone])} aria-hidden />}
      <span className="font-body whitespace-nowrap text-text">{message}</span>
      {action && (
        <TextButton
          onClick={() => {
            action.onClick();
            onClose();
          }}
        >
          {action.label}
        </TextButton>
      )}
      <CloseButton size="sm" label="Dismiss notification" onClick={onClose} />
    </div>
  );
}
