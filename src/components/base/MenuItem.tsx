import type { LucideIcon } from 'lucide-react';
import { classes, focusRingInside } from '../../styles/classes';

export type MenuItemProps = {
  icon: LucideIcon;
  label: string;
  current: boolean;
  onClick: () => void;
};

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
