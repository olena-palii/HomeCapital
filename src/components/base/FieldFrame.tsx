import { useContext, useId } from 'react';
import type { ReactNode } from 'react';
import { FieldLabelHidden } from './field-label';

export type FieldProps = {
  /** The visible label above the field; with it the field fills the width of its place. */
  label?: string;
  /** Adds `*` after the label. */
  required?: boolean;
  /** Shown under the field; the border turns `danger-light`. */
  error?: string;
  disabled?: boolean;
  /** The accessible name of a field without a visible label. */
  'aria-label'?: string;
};

/** What a control needs to be tied to its label and its error. */
export type FieldControlProps = {
  id: string;
  'aria-invalid'?: true;
  'aria-describedby'?: string;
};

/** Label above and error under a field of [user-interface.md 2.5](../../../docs/design/user-interface.md#25-form-fields). */
export function FieldFrame({
  label,
  required,
  error,
  children,
}: FieldProps & { children: (control: FieldControlProps) => ReactNode }) {
  const id = useId();
  const hidden = useContext(FieldLabelHidden);
  const errorId = `${id}-error`;
  // A field without a label and an error is the control alone, so it fits in a row of other controls.
  if (!label && !error) return children({ id });
  return (
    <div className="flex flex-col gap-1">
      {label && (
        <label htmlFor={id} className={hidden ? 'sr-only' : 'font-label text-text'}>
          {required ? `${label} *` : label}
        </label>
      )}
      {children(error ? { id, 'aria-invalid': true, 'aria-describedby': errorId } : { id })}
      {error && (
        <p id={errorId} className="font-caption text-danger-light">
          {error}
        </p>
      )}
    </div>
  );
}
