import { classes, focusRing } from '../../styles/classes';
import { FieldFrame } from './FieldFrame';
import { fieldBorder, fieldDisabled } from './field-styles';
import type { FieldProps } from './FieldFrame';

export type ColorFieldProps = Omit<FieldProps, 'error'> & {
  /** `#rrggbb`, in any case. */
  value: string;
  onChange: (value: string) => void;
};

/**
 * Color field of [user-interface.md 2.5](../../../docs/design/user-interface.md#25-form-fields): a swatch that opens
 * the system color picker, with the hex code next to it.
 */
export function ColorField({ label, required, disabled, 'aria-label': name, value, onChange }: ColorFieldProps) {
  const hex = value.toLowerCase();
  return (
    <FieldFrame label={label} required={required}>
      {(control) => (
        <div className="flex items-center gap-2">
          <input
            {...control}
            type="color"
            aria-label={name}
            disabled={disabled}
            value={hex}
            onChange={(event) => onChange(event.target.value)}
            className={classes(
              'size-8.5 shrink-0 cursor-pointer appearance-none rounded-md bg-surface p-0',
              '[&::-webkit-color-swatch]:rounded-[5px] [&::-webkit-color-swatch]:border-none',
              '[&::-webkit-color-swatch-wrapper]:p-0',
              fieldBorder(undefined),
              fieldDisabled,
              focusRing,
            )}
          />
          <span className="font-numeric text-text-secondary">{hex}</span>
        </div>
      )}
    </FieldFrame>
  );
}
