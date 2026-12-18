import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { classes } from '../../styles/classes';
import { DialogBody, DialogClose, DialogFooter, DialogFrame, DialogTitle } from './Dialog';
import type { DialogSize } from './Dialog';

/** The color of an alert: of an error, a warning, a success, or plain information. */
export type AlertTone = 'danger' | 'warning' | 'success' | 'neutral';

const tones: Record<AlertTone, string> = {
  danger: 'bg-danger-soft text-danger',
  warning: 'bg-warning-soft text-warning',
  success: 'bg-success-soft text-success',
  neutral: 'bg-surface-subtle text-text-muted',
};

export type AlertDialogProps = {
  tone: AlertTone;
  /** Any Lucide icon, drawn in the color of the tone in a soft circle. */
  icon: LucideIcon;
  /** Shown beside the icon and names the dialog. */
  title: string;
  /** The text under the title; paragraphs are 8px apart. */
  children: ReactNode;
  /** The buttons at the bottom right, in the order they are shown. */
  actions: ReactNode;
  /** Called on X and Esc; the page then stops rendering it. */
  onClose: () => void;
  /** While it works: X is disabled and Esc does nothing; the page disables its own buttons. */
  busy?: boolean;
  /** `standard` (512px) by default; `wide` (640px) for a text that needs the room on one line. */
  size?: DialogSize;
};

/**
 * A dialog that warns or tells what went wrong ([user-interface.md 2.3](../../../docs/design/user-interface.md#23-dialog-frame)):
 * a large icon in a circle on the left, the title and the content beside it, X at the top right, and the buttons
 * under a line. The same window as `Dialog`.
 */
export function AlertDialog({
  tone,
  icon: Icon,
  title,
  children,
  actions,
  onClose,
  busy = false,
  size = 'standard',
}: AlertDialogProps) {
  return (
    <DialogFrame
      onClose={onClose}
      busy={busy}
      size={size}
      header={<DialogClose busy={busy} className="absolute top-4 right-4" />}
    >
      <DialogBody>
        <div className="flex gap-4 pt-2 pr-6">
          <span className={classes('flex size-10 shrink-0 items-center justify-center rounded-full', tones[tone])}>
            <Icon className="size-5" aria-hidden />
          </span>
          <div className="flex min-w-0 flex-col gap-2">
            <DialogTitle className="font-heading text-heading">{title}</DialogTitle>
            <div className="font-body flex flex-col gap-2 text-text">{children}</div>
          </div>
        </div>
      </DialogBody>
      <DialogFooter>{actions}</DialogFooter>
    </DialogFrame>
  );
}
