import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Dialog as RadixDialog } from 'radix-ui';
import { classes } from '../../styles/classes';
import { CloseButton } from './CloseButton';
import { escapeClearsAttribute } from './escape';

export type DialogSize = 'standard' | 'wide';

const widthsKeeping24pxFromWindowEdges: Record<DialogSize, string> = {
  standard: 'w-[min(512px,calc(100vw-48px))]',
  wide: 'w-[min(640px,calc(100vw-48px))]',
};

export type DialogProps = {
  title: string;
  onClose: () => void;
  busy?: boolean;
  size?: DialogSize;
  children: ReactNode;
};

const notRadixHiddenFormInput = ':not([aria-hidden="true"])';

const firstFocusFieldSelector = [
  'input',
  'textarea',
  '[role="combobox"]',
  '[role="checkbox"]',
  '[aria-haspopup="menu"]',
]
  .map((field) => `${field}:not([disabled])${notRadixHiddenFormInput}:not([tabindex="-1"])`)
  .join(', ');

export type DialogFrameProps = {
  onClose: () => void;
  busy?: boolean;
  size?: DialogSize;
  header: ReactNode;
  children: ReactNode;
};

export function DialogFrame({ onClose, busy = false, size = 'standard', header, children }: DialogFrameProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const [openerWithoutRadixTrigger] = useState(() => document.activeElement as HTMLElement | null);
  return (
    <RadixDialog.Root open onOpenChange={(open) => !open && onClose()}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-50 bg-overlay" />
        <RadixDialog.Content
          aria-describedby={undefined}
          onInteractOutside={(event) => event.preventDefault()}
          onEscapeKeyDown={(event) => {
            const fieldUsesEscItself =
              event.target instanceof Element && event.target.closest(`[${escapeClearsAttribute}]`);
            if (busy || fieldUsesEscItself) event.preventDefault();
          }}
          onOpenAutoFocus={(event) => {
            const field = formRef.current?.querySelector<HTMLElement>(firstFocusFieldSelector);
            if (!field) return;
            event.preventDefault();
            field.focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            openerWithoutRadixTrigger?.focus();
          }}
          className={classes(
            'fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100vh-48px)] -translate-1/2 flex-col overflow-hidden rounded-lg bg-surface',
            widthsKeeping24pxFromWindowEdges[size],
          )}
        >
          {header}
          <form ref={formRef} onSubmit={(event) => event.preventDefault()} className="flex min-h-0 flex-col">
            {children}
          </form>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

export function DialogClose({ busy = false, className }: { busy?: boolean; className?: string }) {
  return (
    <RadixDialog.Close asChild>
      <CloseButton disabled={busy} className={className} />
    </RadixDialog.Close>
  );
}

export const DialogTitle = RadixDialog.Title;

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
  children: ReactNode;
};

export function DialogBody({ children }: DialogBodyProps) {
  return <div className="min-h-0 overflow-y-auto px-6 py-4">{children}</div>;
}

export type DialogFooterProps = {
  children: ReactNode;
};

export function DialogFooter({ children }: DialogFooterProps) {
  return <footer className="flex shrink-0 justify-end gap-2 border-t border-border px-6 py-4">{children}</footer>;
}
