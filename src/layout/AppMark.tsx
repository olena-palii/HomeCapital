/**
 * The column of the app icon (build/icon.svg) without its tile: a pediment, four columns, and a gold base.
 * @param className - size and placement.
 */
export function AppMark({ className }: { className?: string }) {
  return (
    <svg viewBox="262 254 500 515" className={className} aria-hidden>
      <g className="fill-primary">
        <path d="M512 254 L748 372 L276 372 Z" />
        <rect x="291" y="401" width="442" height="37" rx="7" />
        <rect x="328" y="467" width="59" height="221" rx="7" />
        <rect x="431" y="467" width="59" height="221" rx="7" />
        <rect x="534" y="467" width="59" height="221" rx="7" />
        <rect x="637" y="467" width="59" height="221" rx="7" />
      </g>
      <rect x="262" y="717" width="500" height="52" rx="11" className="fill-warning-medium" />
    </svg>
  );
}
