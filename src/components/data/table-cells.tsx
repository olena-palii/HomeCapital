import { cutText, formatAmount, formatDate, formatRate } from '../../format/formatters';
import { Check, X } from 'lucide-react';
import { useRef } from 'react';
import { Tooltip, useIsTextCut } from '../base';
import type { LucideIcon } from 'lucide-react';
import type { CellValue, ColumnKind } from './types';

const softTintOverSurface = (color: string) => `color-mix(in srgb, ${color} 24%, var(--color-surface))`;

const shadedForTheme = (color: string) => `color-mix(in srgb, ${color}, black var(--badge-icon-shade))`;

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
        style={color ? { backgroundColor: softTintOverSurface(color) } : undefined}
      >
        {color && !Icon && (
          <span data-dot aria-hidden className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
        )}
        {color && Icon && <Icon aria-hidden className="size-4 shrink-0" style={{ color: shadedForTheme(color) }} />}
        {!color && Icon && <Icon aria-hidden className="size-4 shrink-0 text-text-muted" />}
        <CutText text={String(value)} />
      </span>
    );
  return <CutText text={String(value)} />;
}

function CutText({ text, className }: { text: string; className?: string }) {
  const cut = cutText(text);
  return (
    <Tooltip content={text} disabled={cut === text}>
      <span className={className}>{cut}</span>
    </Tooltip>
  );
}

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
