import { cutText, formatAmount, formatDate, formatRate } from '../../format/formatters';
import { Check, X } from 'lucide-react';
import { useRef } from 'react';
import { Tooltip, useIsTextCut } from '../base';
import type { LucideIcon } from 'lucide-react';
import type { CellValue, ColumnKind } from './types';

/** What a cell of a kind shows for its value ([user-interface.md 1.4](../../../docs/design/user-interface.md#14-value-formats)). */
export function CellContent({
  kind,
  value,
  color,
  icon: Icon,
}: {
  kind: ColumnKind;
  value: CellValue;
  color?: string | null;
  icon?: LucideIcon | null;
}) {
  if (value === null || value === undefined) return null;
  if (kind === 'date') return formatDate(String(value));
  if (kind === 'amount') return formatAmount(Number(value));
  if (kind === 'rate') return formatRate(Number(value));
  if (kind === 'flag')
    return value ? (
      <Check role="img" aria-label="Yes" className="inline-block size-4 text-success" />
    ) : (
      <X role="img" aria-label="No" className="inline-block size-4 text-border-strong" />
    );
  if (kind === 'color')
    return (
      <Tooltip content={String(value)}>
        <span
          role="img"
          aria-label={String(value)}
          className="inline-block size-5 rounded-md align-middle"
          style={{ backgroundColor: String(value) }}
        />
      </Tooltip>
    );
  if (kind === 'longText') return <WidthCutText text={String(value)} />;
  if (kind === 'badge')
    return (
      <span
        data-badge
        className="inline-flex items-center gap-1.5 rounded-md bg-surface-subtle px-2 py-0.5 text-text"
        // A badge with a color stands on a soft tint of it: 24% of the color over the surface.
        style={color ? { backgroundColor: `color-mix(in srgb, ${color} 24%, var(--color-surface))` } : undefined}
      >
        {/* The color as the backend returns it, such as a category's: a dot, or the icon in that color. */}
        {color && !Icon && (
          <span data-dot aria-hidden className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
        )}
        {color && Icon && (
          // Darker in the light theme, so the icon of a light color stands out from the tint.
          <Icon
            aria-hidden
            className="size-4 shrink-0"
            style={{ color: `color-mix(in srgb, ${color}, black var(--badge-icon-shade))` }}
          />
        )}
        {/* A value of a fixed list, such as the type of a tax, is told by its icon. */}
        {!color && Icon && <Icon aria-hidden className="size-4 shrink-0 text-text-muted" />}
        <CutText text={String(value)} />
      </span>
    );
  return <CutText text={String(value)} />;
}

/** Text cut with "..." when it is long, with the whole text in a tooltip. */
function CutText({ text, className }: { text: string; className?: string }) {
  const cut = cutText(text);
  return (
    <Tooltip content={text} disabled={cut === text}>
      <span className={className}>{cut}</span>
    </Tooltip>
  );
}

/**
 * Text as wide as a long text column (208px of text, 240px with the padding), cut with "..." where it runs out of
 * room, with the whole text in a tooltip; the column keeps its width whatever the text.
 */
function WidthCutText({ text }: { text: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const cut = useIsTextCut(ref, text);
  return (
    <Tooltip content={text} disabled={!cut}>
      <span ref={ref} className="block w-52 truncate">
        {text}
      </span>
    </Tooltip>
  );
}
