import { useContext, useId } from 'react';
import type { ReactNode } from 'react';
import { Info } from 'lucide-react';
import { classes, focusRing } from '../../styles/classes';
import { FieldLabelHidden } from './field-label';
import { Tooltip } from './Tooltip';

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
  /** What the field is for: the tooltip of an `Info` icon after the label, and the description of the field. */
  info?: string;
};

/** What a control needs to be tied to its label and its error. */
export type FieldControlProps = {
  id: string;
  'aria-invalid'?: true;
  'aria-describedby'?: string;
};

/** Label above, with its info icon, and error under a field of [user-interface.md 2.5](../../../docs/design/user-interface.md#25-form-fields). */
export function FieldFrame({
  label,
  required,
  error,
  info,
  children,
}: FieldProps & { children: (control: FieldControlProps) => ReactNode }) {
  const id = useId();
  const hidden = useContext(FieldLabelHidden);
  const errorId = `${id}-error`;
  const infoId = `${id}-info`;
  // A field without a label and an error is the control alone, so it fits in a row of other controls.
  if (!label && !error) return children({ id });
  // Info belongs to a visible label: a field without one has no place for the icon.
  const shownInfo = label && !hidden ? info : undefined;
  const describedBy = [shownInfo && infoId, error && errorId].filter(Boolean).join(' ') || undefined;
  return (
    <div className="flex flex-col gap-1">
      {label && (
        <div className="flex items-center gap-1">
          <label htmlFor={id} className={hidden ? 'sr-only' : 'font-label text-text'}>
            {required ? `${label} *` : label}
          </label>
          {shownInfo && (
            <>
              <Tooltip content={shownInfo}>
                <button
                  type="button"
                  aria-label={`About ${label}`}
                  className={classes('rounded-sm text-text-secondary', focusRing)}
                >
                  <Info size={14} aria-hidden />
                </button>
              </Tooltip>
              <span id={infoId} className="sr-only">
                {shownInfo}
              </span>
            </>
          )}
        </div>
      )}
      {children({
        id,
        ...(error && { 'aria-invalid': true as const }),
        ...(describedBy && { 'aria-describedby': describedBy }),
      })}
      {error && (
        <p id={errorId} className="font-caption text-danger-light">
          {error}
        </p>
      )}
    </div>
  );
}
