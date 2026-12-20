import { classes } from '../../styles/classes';

export function expandableRowClass(open: boolean, clickable = true): string {
  return classes(
    clickable && 'group cursor-pointer',
    open ? 'bg-surface-muted' : clickable && 'hover:bg-surface-muted',
  );
}
