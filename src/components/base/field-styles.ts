import { classes, focusRing } from '../../styles/classes';

// The look of the fields of user-interface.md 2.5, shared by the fields and the dropdown.

/** A disabled field: dimmed, and no hover. */
export const fieldDisabled = 'disabled:pointer-events-none disabled:opacity-50';

/** The border of a field: `danger-light` with an error, whatever the hover. */
export function fieldBorder(error: string | undefined): string {
  return error ? 'border border-danger-light' : 'border border-border-strong hover:border-text-faint';
}

/** The look of a text field; `padding` sets its height, `font` its text style. */
export function textField(error: string | undefined, padding: string, font = 'font-body'): string {
  return classes(
    'rounded-md bg-surface px-3 text-text placeholder:text-text-faint',
    font,
    padding,
    fieldBorder(error),
    fieldDisabled,
    focusRing,
  );
}
