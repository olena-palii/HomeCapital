export function isBenignError(message: string): boolean {
  return message.includes('ResizeObserver loop');
}

export function ignoreBenignErrors(): void {
  window.addEventListener('error', (event) => {
    if (!isBenignError(event.message)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  });
}
