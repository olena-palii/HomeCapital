/**
 * Whether an error is one the browser reports although nothing is wrong: ResizeObserver could not deliver every
 * resize within one animation frame and delivers the rest in the next one.
 * @param message - the message of the error.
 */
export function isBenignError(message: string): boolean {
  return message.includes('ResizeObserver loop');
}

/** Keeps benign errors out of the console, so the main process does not log them as renderer errors. */
export function ignoreBenignErrors(): void {
  window.addEventListener('error', (event) => {
    if (!isBenignError(event.message)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  });
}
