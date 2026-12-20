import { useId, useRef, useState } from 'react';
import { Popover } from 'radix-ui';
import { ChevronDown } from 'lucide-react';
import { formatNumber } from '../../format/formatters';
import { searchOptions } from './search-options';
import { classes, focusRing } from '../../styles/classes';
import { popupSpacing } from '../../styles/popups';
import { CheckboxBox } from './CheckboxBox';
import type { CheckedState } from './CheckboxBox';
import { DropdownLabel } from './DropdownLabel';
import { OptionContent } from './OptionContent';
import type { OptionMark } from './Select';
import { Tooltip } from './Tooltip';
import { useIsTextCut } from './useIsTextCut';

export type SearchMultiOption<V extends string> = {
  value: V;
  label: string;
  description?: string;
  aside?: string | readonly string[];
} & OptionMark;

export type SearchMultiSelectProps<V extends string> = {
  value: readonly V[];
  onChange: (values: V[]) => void;
  options: readonly SearchMultiOption<V>[];
  placeholder: string;
  allLabel: string;
  searchPlaceholder?: string;
  'aria-label'?: string;
};

const optionRow =
  'font-body flex cursor-pointer items-center gap-2 px-3 py-2 text-text select-none hover:bg-surface-subtle';

function selectedLabel(count: number): string {
  return `${formatNumber(count, 0)} selected`;
}

function triggerLabel<V extends string>({ value, options, placeholder, allLabel }: SearchMultiSelectProps<V>): string {
  if (value.length === 0) return placeholder;
  if (value.length === options.length) return allLabel;
  if (value.length === 1) return options.find((option) => option.value === value[0])?.label ?? placeholder;
  return selectedLabel(value.length);
}

function everyTriggerLabelForStableWidth<V extends string>({
  options,
  placeholder,
  allLabel,
}: SearchMultiSelectProps<V>): string[] {
  const counts = options.slice(2).map((_, i) => selectedLabel(i + 2));
  return [placeholder, allLabel, ...options.map((option) => option.label), ...counts];
}

function nameOverOwnContentIcons<V extends string>(option: SearchMultiOption<V>): string | undefined {
  return option.content === undefined ? undefined : [option.label, option.description].filter(Boolean).join(' ');
}

export function SearchMultiSelect<V extends string>(props: SearchMultiSelectProps<V>) {
  const { value, options, onChange } = props;
  const { searchPlaceholder = 'Search...' } = props;
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const listId = useId();
  const selectAllOnlyOverWholeList = search.trim() === '';
  const shown = searchOptions(options, search);
  const label = triggerLabel(props);
  const selectAllState: CheckedState =
    value.length === 0 ? false : value.length === options.length ? true : 'indeterminate';
  const toggle = (option: SearchMultiOption<V>) => {
    const on = !value.includes(option.value);
    onChange(options.filter((o) => (o.value === option.value ? on : value.includes(o.value))).map((o) => o.value));
  };
  const labelRef = useRef<HTMLSpanElement>(null);
  const truncated = useIsTextCut(labelRef, label);
  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setSearch('');
      }}
    >
      <Tooltip content={label} disabled={!truncated}>
        <Popover.Trigger asChild>
          <button
            type="button"
            role="combobox"
            aria-expanded={open}
            aria-controls={open ? listId : undefined}
            aria-label={props['aria-label']}
            className={classes(
              'group font-body inline-flex max-w-60 cursor-pointer items-center justify-between gap-2 rounded-md',
              'border border-border-strong bg-surface px-3 py-1.5 text-text hover:border-text-faint',
              focusRing,
            )}
          >
            <DropdownLabel label={label} candidates={everyTriggerLabelForStableWidth(props)} ref={labelRef} />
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
              onChange={(event) => setSearch(event.target.value)}
              className="font-body w-full rounded-md px-2 py-1 text-text outline-none placeholder:text-text-faint"
            />
          </div>
          {shown.length === 0 && <div className="font-body px-3 py-2 text-text-muted select-none">No matches</div>}
          <ul
            id={listId}
            role="listbox"
            aria-multiselectable
            aria-label={props['aria-label']}
            className="max-h-64 overflow-y-auto"
          >
            {selectAllOnlyOverWholeList && (
              <li
                role="option"
                aria-selected={selectAllState === true}
                onClick={() => onChange(selectAllState === true ? [] : options.map((o) => o.value))}
                className={optionRow}
              >
                <CheckboxBox checked={selectAllState} />
                <span>Select all</span>
              </li>
            )}
            {shown.map((option) => {
              const chosen = value.includes(option.value);
              const Icon = option.icon;
              return (
                <li
                  key={option.value}
                  role="option"
                  aria-selected={chosen}
                  aria-label={nameOverOwnContentIcons(option)}
                  onClick={() => toggle(option)}
                  className={classes(optionRow, option.emphasized && 'bg-surface-muted')}
                >
                  <CheckboxBox checked={chosen} />
                  {option.content === undefined && Icon && (
                    <Icon aria-hidden className="size-4 shrink-0 text-text-muted" />
                  )}
                  {option.content === undefined ? (
                    <OptionLabel label={option.label} />
                  ) : (
                    <OptionContent label={option.label} content={option.content} />
                  )}
                  {option.description && (
                    <span className="font-caption truncate text-text-muted">{option.description}</span>
                  )}
                  {option.aside && (
                    <span className="font-numeric font-caption ml-auto flex shrink-0 flex-col items-end pl-2 whitespace-nowrap text-text-muted">
                      {(typeof option.aside === 'string' ? [option.aside] : option.aside).map(
                        (line, placeAsTwoMayReadTheSame) => (
                          <span key={placeAsTwoMayReadTheSame}>{line}</span>
                        ),
                      )}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function OptionLabel({ label }: { label: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const cut = useIsTextCut(ref, label);
  return (
    <Tooltip content={label} disabled={!cut}>
      <span ref={ref} className="line-clamp-2 min-w-0 break-words">
        {label}
      </span>
    </Tooltip>
  );
}
