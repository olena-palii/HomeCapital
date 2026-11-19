import { useRef } from 'react';
import { Calendar } from 'lucide-react';
import { classes, focusRing } from '../../styles/classes';
import { FieldFrame } from './FieldFrame';
import { fieldBorder } from './field-styles';
import { Tooltip } from './Tooltip';
import { filterDate } from './date-mask';
import { useMask } from './useMask';
import type { TextInputProps } from './TextInput';

/** A date as the calendar takes it. */
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Date field of [user-interface.md 2.5](../../../docs/design/user-interface.md#25-form-fields): a date typed as
 * `YYYY-MM-DD` with the dashes put in, or picked in the calendar that the button opens.
 */
export function DateField({ label, required, error, disabled, 'aria-label': name, value, onChange }: TextInputProps) {
  const pickerRef = useRef<HTMLInputElement>(null);
  const masked = useMask(filterDate, value, onChange);
  return (
    <FieldFrame label={label} required={required} error={error}>
      {(control) => (
        // The frame draws the field around the text and the button; the focus ring of the text is drawn on it.
        <div
          className={classes(
            'relative flex w-36 items-center gap-2 rounded-md bg-surface px-3 py-1.5',
            disabled && 'pointer-events-none opacity-50',
            fieldBorder(error),
            'has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2',
            'has-[input:focus-visible]:outline-focus',
          )}
        >
          <input
            {...control}
            className="font-numeric min-w-0 flex-1 text-text outline-none placeholder:text-text-faint"
            placeholder="YYYY-MM-DD"
            {...masked}
            aria-label={name}
            disabled={disabled}
            value={value}
          />
          <Tooltip content="Choose date">
            <button
              type="button"
              aria-label="Choose date"
              disabled={disabled}
              onClick={() => pickerRef.current?.showPicker()}
              className={classes('shrink-0 cursor-pointer rounded-sm text-text-secondary hover:text-text', focusRing)}
            >
              <Calendar className="size-4" aria-hidden />
            </button>
          </Tooltip>
          {/* The calendar of the system, opened by the button and shown under it; it takes a date only when it is valid. */}
          <input
            ref={pickerRef}
            type="date"
            tabIndex={-1}
            aria-hidden
            className="pointer-events-none absolute right-0 bottom-0 size-0 opacity-0"
            value={datePattern.test(value) ? value : ''}
            onChange={(event) => onChange(event.target.value)}
          />
        </div>
      )}
    </FieldFrame>
  );
}
