import { useEffect, useId, useRef, useState } from 'react';
import { Popover } from 'radix-ui';
import { ChevronDown } from 'lucide-react';
import { searchOptions } from './search-options';
import { classes, focusRing } from '../../styles/classes';
import { popupSpacing } from '../../styles/popups';
import { DropdownLabel } from './DropdownLabel';
import { OptionContent } from './OptionContent';
import { FieldFrame } from './FieldFrame';
import type { OptionMark } from './Select';
import { Tooltip } from './Tooltip';
import { useIsTextCut } from './useIsTextCut';
import { fieldBorder } from './field-styles';
import type { FieldProps } from './FieldFrame';

/** An option of a `SearchSelect`. */
export type SearchOption = {
  value: string;
  label: string;
  /** Shown after the label in the list only, such as a currency's name; never in the trigger. */
  description?: string;
  /** What the trigger shows for the chosen option when it is not the label: a code with its name, "CZ Czechia". */
  chosenLabel?: string;
  /** Words the search also finds the option by, never shown: the country and the name of a time zone. */
  keywords?: string;
} & OptionMark;

export type SearchSelectProps = Omit<FieldProps, 'className'> & {
  /** The chosen value; `undefined` shows the placeholder. */
  value: string | undefined;
  onChange: (value: string) => void;
  options: readonly SearchOption[];
  placeholder?: string;
  /** Placeholder of the search field in the list. */
  searchPlaceholder?: string;
};

/**
 * Single-select dropdown with a search field, for a long list such as every currency
 * ([user-interface.md 2](../../../docs/design/user-interface.md#2-components)). The trigger looks like `Select`.
 */
export function SearchSelect({
  label: fieldLabel,
  required,
  error,
  'aria-label': name,
  value,
  onChange,
  options,
  placeholder,
  searchPlaceholder = 'Search...',
  disabled,
}: SearchSelectProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  // The option Enter picks: the first match after each keystroke, moved by the arrows.
  const [highlight, setHighlight] = useState(0);
  const listId = useId();
  const shown = searchOptions(options, search);
  const chosen = options.find((option) => option.value === value);
  const label = chosen?.chosenLabel ?? chosen?.label ?? placeholder ?? '';
  const labelRef = useRef<HTMLSpanElement>(null);
  // A label cut to the trigger's width is shown whole in a tooltip, like `Select`.
  const truncated = useIsTextCut(labelRef, label);
  const candidates = [
    ...(placeholder ? [placeholder] : []),
    ...options.map((option) => option.chosenLabel ?? option.label),
  ];
  const pick = (option: SearchOption) => {
    onChange(option.value);
    setOpen(false);
  };
  const optionId = (index: number) => `${listId}-${index}`;
  // The highlighted option stays in view while the arrows move it through a long list.
  useEffect(() => {
    if (open) document.getElementById(optionId(highlight))?.scrollIntoView({ block: 'nearest' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, highlight]);
  return (
    <FieldFrame label={fieldLabel} required={required} error={error}>
      {(control) => (
        <Popover.Root
          open={open}
          onOpenChange={(next) => {
            setOpen(next);
            // A list opens with every option.
            if (next) {
              setSearch('');
              setHighlight(0);
            }
          }}
        >
          <Tooltip content={label} disabled={!truncated}>
            <Popover.Trigger asChild>
              <button
                type="button"
                role="combobox"
                aria-expanded={open}
                aria-controls={open ? listId : undefined}
                {...control}
                aria-label={name}
                disabled={disabled}
                data-placeholder={value === undefined ? '' : undefined}
                className={classes(
                  'group font-body inline-flex cursor-pointer items-center justify-between gap-2 rounded-md',
                  fieldLabel ? 'w-full' : 'max-w-60',
                  'bg-surface px-3 py-1.5 text-text',
                  fieldBorder(error),
                  'data-[placeholder]:text-text-faint disabled:pointer-events-none disabled:opacity-50',
                  focusRing,
                )}
              >
                <span className="flex min-w-0">
                  <DropdownLabel label={label} candidates={candidates} ref={labelRef} />
                </span>
                <ChevronDown
                  className="size-4 shrink-0 transition-transform group-data-[state=open]:rotate-180"
                  aria-hidden
                />
              </button>
            </Popover.Trigger>
          </Tooltip>
          <Popover.Portal>
            <Popover.Content
              align="start"
              sideOffset={popupSpacing.listOffset}
              collisionPadding={popupSpacing.windowPadding}
              className="z-50 max-w-80 min-w-(--radix-popover-trigger-width) rounded-md border border-border bg-surface-elevated shadow-lg"
            >
              <div className="border-b border-border p-2">
                <input
                  type="text"
                  aria-label={searchPlaceholder}
                  placeholder={searchPlaceholder}
                  value={search}
                  aria-controls={listId}
                  aria-activedescendant={shown.length > 0 ? optionId(highlight) : undefined}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setHighlight(0);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'ArrowDown') setHighlight(Math.min(highlight + 1, shown.length - 1));
                    else if (event.key === 'ArrowUp') setHighlight(Math.max(highlight - 1, 0));
                    else if (event.key === 'Enter' && shown[highlight]) pick(shown[highlight]);
                    else return;
                    event.preventDefault();
                  }}
                  className="font-body w-full rounded-md px-2 py-1 text-text outline-none placeholder:text-text-faint"
                />
              </div>
              {shown.length === 0 && <div className="font-body px-3 py-2 text-text-muted select-none">No matches</div>}
              <ul id={listId} role="listbox" aria-label={fieldLabel ?? name} className="max-h-64 overflow-y-auto">
                {shown.map((option, index) => (
                  <li
                    key={option.value}
                    id={optionId(index)}
                    role="option"
                    aria-selected={option.value === value}
                    // Own content has icons with names of their own: the option is still named by its label.
                    aria-label={
                      option.content === undefined
                        ? undefined
                        : [option.label, option.description].filter(Boolean).join(' ')
                    }
                    data-highlighted={index === highlight ? '' : undefined}
                    onMouseMove={() => setHighlight(index)}
                    onClick={() => pick(option)}
                    className={classes(
                      'font-body flex cursor-pointer items-baseline gap-2 px-3 py-2 text-text select-none',
                      'data-[highlighted]:bg-surface-subtle aria-selected:font-bold',
                      option.emphasized && 'bg-surface-muted',
                    )}
                  >
                    {option.content === undefined && option.icon && (
                      <option.icon aria-hidden className="size-4 shrink-0 self-center text-text-muted" />
                    )}
                    {option.content === undefined ? (
                      <span>{option.label}</span>
                    ) : (
                      <OptionContent label={option.label} content={option.content} />
                    )}
                    {option.description && (
                      <span
                        className={classes(
                          'font-caption font-normal text-text-muted',
                          // After own content, which is cut on its own, the description stays whole.
                          option.content === undefined ? 'truncate' : 'shrink-0',
                        )}
                      >
                        {option.description}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      )}
    </FieldFrame>
  );
}
