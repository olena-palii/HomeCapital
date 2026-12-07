import { useEffect, useId, useRef, useState } from 'react';
import { Popover } from 'radix-ui';
import { classes } from '../../styles/classes';
import { popupSpacing } from '../../styles/popups';
import { FieldFrame } from './FieldFrame';
import { textField } from './field-styles';
import type { TextInputProps } from './TextInput';

/** A value to offer, with a muted description after it, such as the name of a code; typing finds it by either. */
export type ComboSuggestion = { value: string; description?: string };

export type ComboInputProps = TextInputProps & {
  /** Values to offer while typing, such as the names already stored; any other text can be typed too. */
  suggestions: readonly (string | ComboSuggestion)[];
};

/**
 * One-line text field that offers the suggestions containing the typed text
 * ([user-interface.md 2](../../../docs/design/user-interface.md#2-components)). Looks like `TextInput`; the list looks
 * like the list of `SearchSelect`.
 */
export function ComboInput({
  label,
  required,
  error,
  disabled,
  'aria-label': name,
  value,
  onChange,
  placeholder,
  suggestions,
}: ComboInputProps) {
  // The list opens on a click, on typing, or on the down arrow, never on the focus alone, so a dialog that focuses a
  // filled field shows no list; it closes on a pick, Esc, or leaving the field.
  const [open, setOpen] = useState(false);
  // Whether the text was typed since the list opened: an opened list offers every suggestion, a typed text narrows it.
  const [typed, setTyped] = useState(false);
  // The suggestion Enter picks; none until an arrow moves to one, so Enter alone completes the form.
  const [highlight, setHighlight] = useState<number | undefined>(undefined);
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const text = typed ? value.trim().toLowerCase() : '';
  const shown = suggestions
    .map((suggestion) => (typeof suggestion === 'string' ? { value: suggestion } : suggestion))
    .filter((suggestion) =>
      [suggestion.value, suggestion.description].some((part) => part?.toLowerCase().includes(text)),
    );
  const openList = () => {
    if (open) return;
    setOpen(true);
    setTyped(false);
    setHighlight(undefined);
  };
  const listed = open && shown.length > 0;
  const optionId = (index: number) => `${listId}-${index}`;
  const pick = (suggestion: string) => {
    onChange(suggestion);
    setOpen(false);
  };
  // The highlighted suggestion stays in view while the arrows move it through a long list.
  useEffect(() => {
    if (listed && highlight !== undefined)
      document.getElementById(optionId(highlight))?.scrollIntoView({ block: 'nearest' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listed, highlight]);
  return (
    <FieldFrame label={label} required={required} error={error}>
      {(control) => (
        <Popover.Root open={listed} onOpenChange={(next) => !next && setOpen(false)}>
          <Popover.Anchor asChild>
            <input
              {...control}
              ref={inputRef}
              type="text"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={listed}
              aria-controls={listed ? listId : undefined}
              aria-activedescendant={listed && highlight !== undefined ? optionId(highlight) : undefined}
              className={textField(error, 'py-1.5')}
              aria-label={name}
              disabled={disabled}
              placeholder={placeholder}
              autoComplete="off"
              value={value}
              onChange={(event) => {
                onChange(event.target.value);
                setOpen(true);
                setTyped(true);
                setHighlight(undefined);
              }}
              onClick={openList}
              onBlur={() => setOpen(false)}
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown') {
                  if (!open) {
                    openList();
                    setHighlight(0);
                  } else setHighlight(highlight === undefined ? 0 : Math.min(highlight + 1, shown.length - 1));
                } else if (event.key === 'ArrowUp' && listed) {
                  setHighlight(Math.max((highlight ?? 0) - 1, 0));
                } else if (event.key === 'Enter' && listed && highlight !== undefined && shown[highlight]) {
                  pick(shown[highlight].value);
                } else return;
                event.preventDefault();
              }}
            />
          </Popover.Anchor>
          <Popover.Portal>
            <Popover.Content
              align="start"
              sideOffset={popupSpacing.listOffset}
              collisionPadding={popupSpacing.windowPadding}
              // The focus stays in the field while the list is open.
              onOpenAutoFocus={(event) => event.preventDefault()}
              onCloseAutoFocus={(event) => event.preventDefault()}
              // The field is outside the list: its focus and clicks keep the list open.
              onInteractOutside={(event) => {
                if (event.target === inputRef.current) event.preventDefault();
              }}
              className="z-50 max-w-80 min-w-(--radix-popper-anchor-width) rounded-md border border-border bg-surface-elevated shadow-lg"
            >
              <ul id={listId} role="listbox" aria-label={label ?? name} className="max-h-64 overflow-y-auto">
                {shown.map((suggestion, index) => (
                  <li
                    key={suggestion.value}
                    id={optionId(index)}
                    role="option"
                    aria-selected={index === highlight}
                    aria-label={[suggestion.value, suggestion.description].filter(Boolean).join(' ')}
                    data-highlighted={index === highlight ? '' : undefined}
                    onMouseMove={() => setHighlight(index)}
                    // Picked before the field loses the focus, which would close the list.
                    onMouseDown={(event) => {
                      event.preventDefault();
                      pick(suggestion.value);
                    }}
                    className={classes(
                      'font-body flex cursor-pointer items-baseline gap-2 px-3 py-2 text-text select-none',
                      'data-[highlighted]:bg-surface-subtle',
                    )}
                  >
                    <span>{suggestion.value}</span>
                    {suggestion.description && (
                      <span className="font-caption truncate font-normal text-text-muted">
                        {suggestion.description}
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
