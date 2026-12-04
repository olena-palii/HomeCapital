import type { LucideIcon } from 'lucide-react';
import { classes, focusRingInside } from '../../styles/classes';

export type MenuItemProps = {
  icon: LucideIcon;
  label: string;
  /** The item of the page shown: it is highlighted and named the current page. */
  current: boolean;
  onClick: () => void;
};

/**
 * An item of a menu of pages ([user-interface.md 3.3](../../../docs/design/user-interface.md#33-sidebar)): an icon and
 * a name across the whole width of the menu, as in the sidebar and in the settings.
 */
export function MenuItem({ icon: Icon, label, current, onClick }: MenuItemProps) {
  return (
    <button
      type="button"
      aria-current={current ? 'page' : undefined}
      onClick={onClick}
      className={classes(
        'font-body flex w-full cursor-pointer items-center gap-3 px-4 py-2 text-left',
        current ? 'bg-primary text-on-primary' : 'text-text hover:bg-border',
        focusRingInside,
      )}
    >
      <Icon className="size-4" aria-hidden />
      {label}
    </button>
  );
}
