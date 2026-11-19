import { afterEach, beforeEach, vi } from 'vitest';
import type { MockInstance } from 'vitest';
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
