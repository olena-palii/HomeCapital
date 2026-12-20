import { classes, focusRing } from '../../styles/classes';

export const fieldDisabled = 'disabled:pointer-events-none disabled:opacity-50';

export function fieldBorder(error: string | undefined): string {
  return error ? 'border border-danger-light' : 'border border-border-strong hover:border-text-faint';
}

export function textField(error: string | undefined, heightPadding: string, font = 'font-body'): string {
  return classes(
    'rounded-md bg-surface px-3 text-text placeholder:text-text-faint',
    font,
    heightPadding,
    fieldBorder(error),
    fieldDisabled,
    focusRing,
  );
}
