import { Check, Minus } from 'lucide-react';
import { classes } from '../../styles/classes';

export type CheckedState = boolean | 'indeterminate';

/** The square of a checkbox: `border-strong` when unchecked, `primary` with `Check` or `Minus` otherwise. */
export function CheckboxBox({ checked }: { checked: CheckedState }) {
  return (
    <span
      aria-hidden
      className={classes(
        'inline-flex size-4 shrink-0 items-center justify-center rounded-sm border',
        checked === false ? 'border-border-strong bg-surface' : 'border-primary bg-primary text-on-primary',
      )}
    >
      {checked === true && <Check className="size-3" strokeWidth={3} />}
      {checked === 'indeterminate' && <Minus className="size-3" strokeWidth={3} />}
    </span>
  );
}
