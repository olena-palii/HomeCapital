import { page } from 'vitest/browser';

export const APP_WINDOW_OPENING_SIZE = { width: 1280, height: 800 };

const VITEST_BROWSER_DEFAULT_VIEWPORT = { width: 414, height: 896 };

export async function viewportOfOpeningAppWindow(): Promise<void> {
  await page.viewport(APP_WINDOW_OPENING_SIZE.width, APP_WINDOW_OPENING_SIZE.height);
}

export async function defaultTestViewport(): Promise<void> {
  await page.viewport(VITEST_BROWSER_DEFAULT_VIEWPORT.width, VITEST_BROWSER_DEFAULT_VIEWPORT.height);
}
