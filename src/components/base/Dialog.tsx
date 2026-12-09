import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Dialog as RadixDialog } from 'radix-ui';
import { classes } from '../../styles/classes';
import { CloseButton } from './CloseButton';
import { escapeClearsAttribute } from './escape';

/** How wide a dialog is: 512px, or 640px for content that needs the room, such as the statement wizard. */
export type DialogSize = 'standard' | 'wide';

/** The width of a dialog, which keeps 24px from the edges of a narrower window. */
const widths: Record<DialogSize, string> = {
  standard: 'w-[min(512px,calc(100vw-48px))]',
  wide: 'w-[min(640px,calc(100vw-48px))]',
};

export type DialogProps = {
  /** Shown at the top left and names the dialog. */
  title: string;
  /** Called when the user closes the dialog; the page then stops rendering it. */
  onClose: () => void;
  /** While saving: X is disabled and Esc does nothing; the page disables its own buttons and fields. */
  busy?: boolean;
  /** `standard` (512px) by default. */
  size?: DialogSize;
  /** A `DialogBody` with the content, then a `DialogFooter` with the buttons. */
  children: ReactNode;
};

/**
 * Form controls that take the focus when a dialog opens. Radix also renders hidden inputs for a checkbox or a
 * dropdown inside a form; those are `aria-hidden` and skipped.
 */
const fieldSelector = ['input', 'textarea', '[role="combobox"]', '[role="checkbox"]', '[aria-haspopup="menu"]']
  .map((field) => `${field}:not([disabled]):not([aria-hidden="true"]):not([tabindex="-1"])`)
  .join(', ');

export type DialogFrameProps = {
  /** Called on X and Esc. */
  onClose: () => void;
  /** While saving: Esc does nothing. */
  busy?: boolean;
  /** `standard` (512px) by default. */
  size?: DialogSize;
  /** The top of the window; it or the children hold the `DialogTitle` that names the dialog. */
  header: ReactNode;
  children: ReactNode;
};

/**
 * The window shared by `Dialog` and `AlertDialog`: overlay, focus, Esc, and clicks outside
 * ([user-interface.md 2.3](../../../docs/design/user-interface.md#23-dialog-frame)); open while rendered.
 */
export function DialogFrame({ onClose, busy = false, size = 'standard', header, children }: DialogFrameProps) {
  const formRef = useRef<HTMLFormElement>(null);
  // The page opens the dialog with its own button, not a Radix trigger, so the frame remembers where to return.
  const [opener] = useState(() => document.activeElement as HTMLElement | null);
  return (
    <RadixDialog.Root open onOpenChange={(open) => !open && onClose()}>
      <RadixDialog.Portal>
        {/* The layer of popups: dropdowns and tooltips opened inside the dialog are added later, so they stay above. */}
        <RadixDialog.Overlay className="fixed inset-0 z-50 bg-overlay" />
        <RadixDialog.Content
          aria-describedby={undefined}
          // A missed click outside the window must not lose what the user entered.
          onInteractOutside={(event) => event.preventDefault()}
          // Esc that a field uses itself, such as clearing a search, leaves the dialog open.
          onEscapeKeyDown={(event) => {
            const own = event.target instanceof Element && event.target.closest(`[${escapeClearsAttribute}]`);
            if (busy || own) event.preventDefault();
          }}
          // The first field takes the focus; without one, Radix focuses X, the first button.
          onOpenAutoFocus={(event) => {
            const field = formRef.current?.querySelector<HTMLElement>(fieldSelector);
            if (!field) return;
            event.preventDefault();
            field.focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            opener?.focus();
          }}
          className={classes(
            'fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100vh-48px)] -translate-1/2 flex-col overflow-hidden rounded-lg bg-surface',
            widths[size],
          )}
        >
          {header}
          {/*
            Enter in a single-line field clicks the submit button, which does the work in its onClick.
            Only DialogBody scrolls: the top above it and the footer below it stay in place.
          */}
          <form ref={formRef} onSubmit={(event) => event.preventDefault()} className="flex min-h-0 flex-col">
            {children}
          </form>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

/** The X at the top right of a dialog; disabled while it saves. */
export function DialogClose({ busy = false, className }: { busy?: boolean; className?: string }) {
  return (
    <RadixDialog.Close asChild>
      <CloseButton disabled={busy} className={className} />
    </RadixDialog.Close>
  );
}

/** The title of a dialog, which names it. */
export const DialogTitle = RadixDialog.Title;

/**
 * Dialog frame of [user-interface.md 2.3](../../../docs/design/user-interface.md#23-dialog-frame): open while
 * rendered.
 */
export function Dialog({ title, onClose, busy = false, size, children }: DialogProps) {
  return (
    <DialogFrame
      onClose={onClose}
      busy={busy}
      size={size}
      header={
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-border px-6 py-4">
          <DialogTitle className="font-heading text-heading">{title}</DialogTitle>
          <DialogClose busy={busy} />
        </div>
      }
    >
      {children}
    </DialogFrame>
  );
}

export type DialogBodyProps = {
  /** The content of the dialog. */
  children: ReactNode;
};

/** The content of a dialog, between the title row and the footer. */
export function DialogBody({ children }: DialogBodyProps) {
  return <div className="min-h-0 overflow-y-auto px-6 py-4">{children}</div>;
}

export type DialogFooterProps = {
  /** The buttons, in the order they are shown. */
  children: ReactNode;
};

/** Button row at the bottom of a dialog. */
export function DialogFooter({ children }: DialogFooterProps) {
  return <footer className="flex shrink-0 justify-end gap-2 border-t border-border px-6 py-4">{children}</footer>;
}
