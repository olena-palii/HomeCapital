import { expect } from 'vitest';
import type { Locator } from 'vitest/browser';

/**
 * Waits until the element shows and returns its locator. `expect.element` looks for a missing element at growing
 * intervals, so one that shows after a delay of the app (a tooltip, a spinner, the result of the sync badge) is
 * noticed up to half a second late; this checks every 20 ms.
 * @param locator - the element that shows after a delay.
 * @returns the same locator.
 */
export async function shown(locator: Locator): Promise<Locator> {
  await expect.poll(() => locator.elements().length, { interval: 20 }).toBeGreaterThan(0);
  return locator;
}
