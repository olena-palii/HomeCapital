import { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { classes, focusRing } from '../../styles/classes';
import { escapeClearsAttribute } from './escape';
import { textField } from './field-styles';
import { Tooltip } from './Tooltip';

export type SearchFieldProps = {
  value: string;
  onChange: (value: string) => void;
  className?: string;
};

const SEARCH_DEBOUNCE_MS = 300;

const roomForSearchIconAndClear = 'pr-9 pl-9';

export function SearchField({ value, onChange, className }: SearchFieldProps) {
  const [text, setText] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [searchFromPage, setSearchFromPage] = useState(value);
  const pageReplacedSearch = value !== searchFromPage;
  if (pageReplacedSearch) {
    setSearchFromPage(value);
    setText(value);
  }
  useEffect(() => clearTimeout(timer.current), [value]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const input = useRef<HTMLInputElement>(null);

  const escClearsTextSoDialogStaysOpen = text !== '' || undefined;
  const type = (next: string) => {
    setText(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => onChange(next), SEARCH_DEBOUNCE_MS);
  };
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
        {...{ [escapeClearsAttribute]: escClearsTextSoDialogStaysOpen }}
        placeholder="Search..."
        className={classes(textField(undefined, 'py-1.5'), 'w-full', roomForSearchIconAndClear)}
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
