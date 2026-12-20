export function ColorDot({ color }: { color: string }) {
  return <span data-dot className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />;
}
