import { afterEach, beforeEach, vi } from 'vitest';
import type { MockInstance } from 'vitest';
import { userEvent } from 'vitest/browser';
// Components are tested with the app's styles, so sizes and positions are the real ones.
import '../../src/styles/index.css';
import { isBenignError } from '../../src/benign-errors';

// A test fails when anything is written to console.error or console.warn, such as a React or Radix warning: in the
// app these point to a defect that should be fixed, and errors are logged as errors of the renderer. Benign errors,
// which the app keeps out of the console, are allowed.
let consoleError: MockInstance<typeof console.error>;
let consoleWarn: MockInstance<typeof console.warn>;

beforeEach(() => {
  consoleError = vi.spyOn(console, 'error');
  consoleWarn = vi.spyOn(console, 'warn');
});

afterEach(() => {
  const messages = [
    ...consoleError.mock.calls
      .map((args) => args.map(String).join(' '))
      .filter((message) => !isBenignError(message))
      .map((message) => `error: ${message}`),
    ...consoleWarn.mock.calls.map((args) => `warn: ${args.map(String).join(' ')}`),
  ];
  consoleError.mockRestore();
  consoleWarn.mockRestore();
  if (messages.length > 0) throw new Error(`The console was written to:\n${messages.join('\n')}`);
});

// The tests of a file share one page, and the page keeps the pointer where a test left it: a component the next test
// renders there would start hovered. The pointer goes to the corner of the window, away from what tests render.
afterEach(async () => {
  await userEvent.hover(document.documentElement, {
    position: { x: window.innerWidth - 1, y: window.innerHeight - 1 },
    force: true,
  });
});
