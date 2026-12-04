import { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { classes, focusRing } from '../../styles/classes';
import { escapeClearsAttribute } from './escape';
import { textField } from './field-styles';
import { Tooltip } from './Tooltip';

export type SearchFieldProps = {
  value: string;
  /** 300 ms after the last keystroke; at once when cleared. */
  onChange: (value: string) => void;
  /** Layout only. */
  className?: string;
};

/** Typing waits this long for the next keystroke before the search is sent. */
const searchDelay = 300;

/** Search field of a data page toolbar ([user-interface.md 4.1](../../../docs/design/user-interface.md#toolbar)). */
export function SearchField({ value, onChange, className }: SearchFieldProps) {
  const [text, setText] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // A new search from the page, such as a reset, replaces what is typed, and what is typed is not sent.
  const [sent, setSent] = useState(value);
  if (value !== sent) {
    setSent(value);
    setText(value);
  }
  useEffect(() => clearTimeout(timer.current), [value]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const input = useRef<HTMLInputElement>(null);

  const type = (next: string) => {
    setText(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => onChange(next), searchDelay);
  };
  /** Empties the field and sends the empty search at once, instead of what was typed. */
  const clear = () => {
    clearTimeout(timer.current);
    setText('');
    onChange('');
    input.current?.focus();
  };

  return (
    <div className={classes('relative w-80', className)}>
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-faint"
        aria-hidden
      />
      <input
        ref={input}
        aria-label="Search"
        // Esc here clears the text, so a dialog around the field stays open.
        {...{ [escapeClearsAttribute]: text !== '' || undefined }}
        placeholder="Search..."
        // Room for the icon on the left and the clear button on the right.
        className={classes(textField(undefined, 'py-1.5'), 'w-full pr-9 pl-9')}
        value={text}
        onChange={(event) => type(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && text !== '') {
            event.preventDefault();
            clear();
          }
        }}
      />
      {text !== '' && (
        <Tooltip content="Clear search">
          <button
            type="button"
            aria-label="Clear search"
            onClick={clear}
            className={classes(
              'absolute top-1/2 right-2 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center',
              'rounded-sm text-text-faint hover:text-text',
              focusRing,
            )}
          >
            <X className="size-4" aria-hidden />
          </button>
        </Tooltip>
      )}
    </div>
  );
}
