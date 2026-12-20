import { afterEach, beforeEach, vi } from 'vitest';
import type { MockInstance } from 'vitest';
import { userEvent } from 'vitest/browser';
import '../../src/styles/index.css';
import { isBenignError } from '../../src/benign-errors';

let consoleError: MockInstance<typeof console.error>;
let consoleWarn: MockInstance<typeof console.warn>;

beforeEach(function spyOnConsole() {
  consoleError = vi.spyOn(console, 'error');
  consoleWarn = vi.spyOn(console, 'warn');
});

afterEach(function failWhenConsoleWasWrittenTo() {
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

afterEach(async function parkPointerInCornerAsTheTestsOfAFileShareOnePage() {
  await userEvent.hover(document.documentElement, {
    position: { x: window.innerWidth - 1, y: window.innerHeight - 1 },
    force: true,
  });
});
