import type { ReactNode } from 'react';
import { DropdownMenu } from 'radix-ui';
import type { LucideIcon } from 'lucide-react';
import { classes } from '../../styles/classes';
import { popupSpacing } from '../../styles/popups';

export type ActionMenuItem = {
  /** Passed to `onSelect` when the item is chosen. */
  value: string;
  label: string;
  icon?: LucideIcon;
  disabled?: boolean;
};

export type ActionMenuProps = {
  /** The button that opens the menu; must forward ref and props (such as `Button` or `RowIconButton`). */
  trigger: ReactNode;
  items: readonly ActionMenuItem[];
  onSelect: (value: string) => void;
  /** Called each time the menu opens, such as to load its items: those that arrive later are added to the open menu. */
  onOpen?: () => void;
  align?: 'start' | 'end';
};

/** A dropdown menu of actions opened from a button trigger. */
export function ActionMenu({ trigger, items, onSelect, onOpen, align = 'start' }: ActionMenuProps) {
  return (
    <DropdownMenu.Root onOpenChange={(open) => open && onOpen?.()}>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align={align}
          sideOffset={popupSpacing.listOffset}
          collisionPadding={popupSpacing.windowPadding}
          className="z-50 max-h-(--radix-dropdown-menu-content-available-height) min-w-40 overflow-y-auto rounded-md border border-border bg-surface-elevated py-1 shadow-lg"
        >
          {items.map(({ value, label, icon: Icon, disabled }) => (
            <DropdownMenu.Item
              key={value}
              disabled={disabled}
              onSelect={() => onSelect(value)}
              className={classes(
                'font-body flex cursor-pointer items-center gap-2 px-3 py-2 text-text outline-none select-none',
                'data-[highlighted]:bg-surface-subtle data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
              )}
            >
              {Icon && <Icon className="size-4 shrink-0 text-text-muted" aria-hidden />}
              {label}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
