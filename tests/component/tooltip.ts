import type { Locator } from 'vitest/browser';
import { shown } from './wait';

export function shownTooltip(scope: Pick<Locator, 'getByRole'>): Promise<Locator> {
  return shown(scope.getByRole('tooltip'));
}
