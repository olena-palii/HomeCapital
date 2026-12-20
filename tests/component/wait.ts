import { expect } from 'vitest';
import type { Locator } from 'vitest/browser';

const POLL_FASTER_THAN_EXPECT_ELEMENT_BACKOFF_MS = 20;

export async function shown(locator: Locator): Promise<Locator> {
  await expect
    .poll(() => locator.elements().length, { interval: POLL_FASTER_THAN_EXPECT_ELEMENT_BACKOFF_MS })
    .toBeGreaterThan(0);
  return locator;
}
