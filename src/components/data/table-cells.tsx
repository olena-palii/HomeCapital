import { cutText, formatAmount, formatDate } from '../../format/formatters';
import { Check, X } from 'lucide-react';
import { Tooltip } from '../base';
import type { CellValue, ColumnKind } from './types';

/** What a cell of a kind shows for its value ([user-interface.md 1.4](../../../docs/design/user-interface.md#14-value-formats)). */
export function CellContent({ kind, value }: { kind: ColumnKind; value: CellValue }) {
  if (value === null || value === undefined) return null;
  if (kind === 'date') return formatDate(String(value));
  if (kind === 'amount') return formatAmount(Number(value));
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
  if (kind === 'badge')
    return <CutText text={String(value)} className="inline-block rounded-md bg-surface-subtle px-2 py-0.5 text-text" />;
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
