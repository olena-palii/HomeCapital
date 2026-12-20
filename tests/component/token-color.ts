export function tokenColor(role: string): string {
  const probe = document.createElement('span');
  probe.style.color = `var(--color-${role})`;
  document.body.appendChild(probe);
  const resolved = getComputedStyle(probe).color;
  probe.remove();
  return resolved;
}
