/**
 * Resolves a semantic color token (e.g. `'success'`, `'danger-soft'`) to Chromium's computed color string.
 * Useful when tokens are computed via `oklch(from ...)` or `color-mix(...)`, so component tests assert the role
 * rather than duplicating floating-point color serializations.
 */
export function tokenColor(role: string): string {
  const probe = document.createElement('span');
  probe.style.color = `var(--color-${role})`;
  document.body.appendChild(probe);
  const resolved = getComputedStyle(probe).color;
  probe.remove();
  return resolved;
}
