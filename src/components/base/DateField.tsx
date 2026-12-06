import { useState } from 'react';
import { Popover } from 'radix-ui';
import { DayPicker } from 'react-day-picker';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { classes, focusRing } from '../../styles/classes';
import { popupSpacing } from '../../styles/popups';
import { FieldFrame } from './FieldFrame';
import { fieldBorder } from './field-styles';
import { Tooltip } from './Tooltip';
import { filterDate } from './date-mask';
import { useMask } from './useMask';
import type { TextInputProps } from './TextInput';

const pad = (n: number) => String(n).padStart(2, '0');

/** The day of a `YYYY-MM-DD` text, or `undefined` while it is not a whole valid date. */
function dayOf(value: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return undefined;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(year, month - 1, day);
  // `new Date` reads years 0 to 99 as 1900 to 1999, so the year is checked too.
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : undefined;
}

/** The arrows of the calendar's month buttons. */
function CalendarChevron({ orientation }: { orientation?: 'left' | 'right' | 'up' | 'down' }) {
  return orientation === 'left' ? (
    <ChevronLeft className="size-4" aria-hidden />
  ) : (
    <ChevronRight className="size-4" aria-hidden />
  );
}

/** A day as `YYYY-MM-DD`. */
const textOf = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** Looks of the calendar's parts, in the app's colors and text styles. */
const calendarClasses = {
  root: 'relative',
  months: 'flex flex-col',
  month: 'flex flex-col gap-2',
  month_caption: 'flex h-7 items-center px-1',
  caption_label: 'font-label text-text',
  nav: 'absolute top-0 right-0 flex items-center gap-1',
  button_previous: classes(
    'inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-text-secondary hover:bg-surface-subtle hover:text-text',
    focusRing,
  ),
  button_next: classes(
    'inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-text-secondary hover:bg-surface-subtle hover:text-text',
    focusRing,
  ),
  month_grid: 'border-collapse',
  weekdays: '',
  weekday: 'font-caption size-8 text-center font-normal text-text-muted',
  week: '',
  day: 'size-8 p-0 text-center',
  day_button: classes(
    'font-numeric inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-text hover:bg-surface-subtle',
    focusRing,
  ),
  selected: '[&>button]:bg-primary [&>button]:text-on-primary [&>button]:hover:bg-primary-hover',
  today: '[&>button]:ring-1 [&>button]:ring-primary [&>button]:ring-inset',
  outside: '[&>button]:text-text-faint',
  disabled: '[&>button]:pointer-events-none [&>button]:opacity-50',
};

/**
 * Date field of [user-interface.md 2.5](../../../docs/design/user-interface.md#25-form-fields): a date typed as
 * `YYYY-MM-DD` with the dashes put in, or picked in the calendar that the button opens.
 */
export function DateField({ label, required, error, disabled, 'aria-label': name, value, onChange }: TextInputProps) {
  const [open, setOpen] = useState(false);
  const masked = useMask(filterDate, value, onChange);
  const selected = dayOf(value);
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
          <Popover.Root open={open} onOpenChange={setOpen}>
            <Tooltip content="Choose date">
              <Popover.Trigger asChild>
                <button
                  type="button"
                  aria-label="Choose date"
                  disabled={disabled}
                  className={classes(
                    'shrink-0 cursor-pointer rounded-sm text-text-secondary hover:text-text',
                    focusRing,
                  )}
                >
                  <Calendar className="size-4" aria-hidden />
                </button>
              </Popover.Trigger>
            </Tooltip>
            <Popover.Portal>
              {/* The month of the field's date, or of today while the field has no whole date. */}
              <Popover.Content
                aria-label="Calendar"
                align="end"
                sideOffset={popupSpacing.listOffset}
                collisionPadding={popupSpacing.windowPadding}
                className="z-50 rounded-md border border-border bg-surface-elevated p-3 shadow-lg"
              >
                <DayPicker
                  mode="single"
                  selected={selected}
                  defaultMonth={selected}
                  onSelect={(date) => {
                    if (date) onChange(textOf(date));
                    setOpen(false);
                  }}
                  weekStartsOn={1}
                  showOutsideDays
                  autoFocus
                  classNames={calendarClasses}
                  components={{ Chevron: CalendarChevron }}
                />
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        </div>
      )}
    </FieldFrame>
  );
}
