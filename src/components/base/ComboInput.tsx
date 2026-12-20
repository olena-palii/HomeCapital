import { useEffect, useId, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import { Popover } from 'radix-ui';
import { classes } from '../../styles/classes';
import { popupSpacing } from '../../styles/popups';
import { FieldFrame } from './FieldFrame';
import { textField } from './field-styles';
import type { TextInputProps } from './TextInput';

export type ComboSuggestion = { value: string; description?: string };

export type ComboInputProps = TextInputProps & {
  suggestions: readonly (string | ComboSuggestion)[];
};

const keepFocusInField = (event: Event) => event.preventDefault();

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
  const [open, setOpen] = useState(false);
  const [typedSinceOpen, setTyped] = useState(false);
  const [highlightForEnter, setHighlight] = useState<number | undefined>(undefined);
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const text = typedSinceOpen ? value.trim().toLowerCase() : '';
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
  const pickBeforeBlurClosesList = (event: MouseEvent, suggestion: string) => {
    event.preventDefault();
    pick(suggestion);
  };
  useEffect(() => {
    if (listed && highlightForEnter !== undefined)
      document.getElementById(`${listId}-${highlightForEnter}`)?.scrollIntoView({ block: 'nearest' });
  }, [listed, highlightForEnter, listId]);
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
              aria-activedescendant={
                listed && highlightForEnter !== undefined ? optionId(highlightForEnter) : undefined
              }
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
                  } else
                    setHighlight(
                      highlightForEnter === undefined ? 0 : Math.min(highlightForEnter + 1, shown.length - 1),
                    );
                } else if (event.key === 'ArrowUp' && listed) {
                  setHighlight(Math.max((highlightForEnter ?? 0) - 1, 0));
                } else if (
                  event.key === 'Enter' &&
                  listed &&
                  highlightForEnter !== undefined &&
                  shown[highlightForEnter]
                ) {
                  pick(shown[highlightForEnter].value);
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
              onOpenAutoFocus={keepFocusInField}
              onCloseAutoFocus={keepFocusInField}
              onInteractOutside={(event) => {
                const fieldOutsideListKeepsItOpen = event.target === inputRef.current;
                if (fieldOutsideListKeepsItOpen) event.preventDefault();
              }}
              className="z-50 max-w-80 min-w-(--radix-popper-anchor-width) rounded-md border border-border bg-surface-elevated shadow-lg"
            >
              <ul id={listId} role="listbox" aria-label={label ?? name} className="max-h-64 overflow-y-auto">
                {shown.map((suggestion, index) => (
                  <li
                    key={suggestion.value}
                    id={optionId(index)}
                    role="option"
                    aria-selected={index === highlightForEnter}
                    aria-label={[suggestion.value, suggestion.description].filter(Boolean).join(' ')}
                    data-highlighted={index === highlightForEnter ? '' : undefined}
                    onMouseMove={() => setHighlight(index)}
                    onMouseDown={(event) => pickBeforeBlurClosesList(event, suggestion.value)}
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
