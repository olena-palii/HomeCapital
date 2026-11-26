import type { Locator } from 'vitest/browser';
import { shown } from './wait';

/**
 * Waits until a tooltip shows, 300 ms after the hover, and returns it.
 * @param scope - where to look for the tooltip: the rendered screen or a locator.
 * @returns the locator of the tooltip.
 */
export function shownTooltip(scope: Pick<Locator, 'getByRole'>): Promise<Locator> {
  return shown(scope.getByRole('tooltip'));
}
