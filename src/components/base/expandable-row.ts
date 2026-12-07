import { classes } from '../../styles/classes';

/**
 * The classes of a table row that opens details under it: with a click it shows a pointer and the `surface-muted`
 * tint on hover, and keeps that tint while it is open.
 * @param open - its details show.
 * @param clickable - a click opens it; a row that cannot be opened has neither the pointer nor the hover.
 */
export function expandableRowClass(open: boolean, clickable = true): string {
  return classes(
    clickable && 'group cursor-pointer',
    open ? 'bg-surface-muted' : clickable && 'hover:bg-surface-muted',
  );
}
