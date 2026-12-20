import { useContext, useId } from 'react';
import type { ReactNode } from 'react';
import { Info } from 'lucide-react';
import { classes, focusRing } from '../../styles/classes';
import { FieldLabelHidden } from './field-label';
import { Tooltip } from './Tooltip';

export type FieldProps = {
  label?: string;
  required?: boolean;
  error?: string;
  disabled?: boolean;
  'aria-label'?: string;
  info?: string;
};

export type FieldControlProps = {
  id: string;
  'aria-invalid'?: true;
  'aria-describedby'?: string;
};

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
  const controlAloneFitsInRowOfControls = !label && !error;
  if (controlAloneFitsInRowOfControls) return children({ id });
  const infoNeedsVisibleLabel = label && !hidden;
  const shownInfo = infoNeedsVisibleLabel ? info : undefined;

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
