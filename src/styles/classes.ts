/** Outline shown on every focusable control, only when it is focused by keyboard. */
export const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus';

/** Joins class names, skipping empty ones. */
export function classes(...names: (string | false | undefined)[]): string {
  return names.filter(Boolean).join(' ');
}

/**
 * The focus ring drawn inside, where an outside one would be cut or covered: tabs and menu items fill the width of
 * their area, and toggle buttons are joined.
 */
export const focusRingInside = 'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus';

/** The look of every tooltip: the base tooltip and the chart tooltip (user-interface.md 2, 4.7). */
export const tooltipBox = 'font-caption rounded-sm bg-primary px-3 py-2 text-on-primary shadow-lg';
