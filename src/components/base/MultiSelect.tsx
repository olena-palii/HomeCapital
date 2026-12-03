import { useRef } from 'react';
import type { ReactNode } from 'react';
import { DropdownMenu } from 'radix-ui';
import { ChevronDown } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { formatNumber } from '../../format/formatters';
import { CheckboxBox } from './CheckboxBox';
import type { CheckedState } from './CheckboxBox';
import { DropdownLabel } from './DropdownLabel';
import { OptionContent } from './OptionContent';
import { useIsTextCut } from './useIsTextCut';
import type { OptionMark, SelectOption } from './Select';
import { classes, focusRing } from '../../styles/classes';
import { popupSpacing } from '../../styles/popups';
import { Tooltip } from './Tooltip';
import { fieldDisabled } from './field-styles';

/** An option of a `MultiSelect`. */
export type MultiSelectOption<V extends string> = SelectOption<V> &
  OptionMark & {
    /** Shown after the label in the list only, such as Closed for a closed account; never in the trigger. */
    description?: string;
  };

export type MultiSelectProps<V extends string> = {
  /** The chosen values. */
  value: readonly V[];
  onChange: (values: V[]) => void;
  options: readonly MultiSelectOption<V>[];
  /** Label while nothing is chosen, such as "Columns". */
  placeholder: string;
  /**
   * Label while everything is chosen, such as "All columns". Without it the list has no Select all, and everything
   * chosen is "{N} selected".
   */
  allLabel?: string;
  /** Layout only. */
  className?: string;
};

/**
 * Label of the trigger ([user-interface.md 2.1](../../../docs/design/user-interface.md#21-multi-select-dropdown)).
 * @returns the all label, the placeholder, the one chosen option's label, or "{N} selected".
 */
function triggerLabel<V extends string>({ value, options, placeholder, allLabel }: MultiSelectProps<V>): string {
  if (value.length === 0) return placeholder;
  if (allLabel !== undefined && value.length === options.length) return allLabel;
  if (value.length === 1) return options.find((option) => option.value === value[0])?.label ?? placeholder;
  return selectedLabel(value.length);
}

function selectedLabel(count: number): string {
  return `${formatNumber(count, 0)} selected`;
}

/** Every label the trigger can show, so its width does not change with the choice. */
function labelCandidates<V extends string>({ options, placeholder, allLabel }: MultiSelectProps<V>): string[] {
  const counts = options.slice(2).map((_, i) => selectedLabel(i + 2));
  return [
    placeholder,
    ...(allLabel === undefined ? [] : [allLabel]),
    ...options.map((option) => option.label),
    ...counts,
  ];
}

/**
 * Multi-select dropdown with Select all ([user-interface.md 2.1](../../../docs/design/user-interface.md#21-multi-select-dropdown)).
 * The trigger is as wide as its longest possible label, up to 240px; a cut label is shown whole in a tooltip.
 */
export function MultiSelect<V extends string>(props: MultiSelectProps<V>) {
  const { value, options } = props;
  // Select all: checked when everything is chosen, a dash when only some is; a click selects all, or none when all.
  const selectAllState: CheckedState =
    value.length === 0 ? false : value.length === options.length ? true : 'indeterminate';
  const label = triggerLabel(props);
  const labelRef = useRef<HTMLSpanElement>(null);
  const truncated = useIsTextCut(labelRef, label);
  return (
    <DropdownMenu.Root>
      <Tooltip content={label} disabled={!truncated}>
        <DropdownMenu.Trigger
          className={classes(
            'group font-body inline-flex max-w-60 cursor-pointer items-center justify-between gap-2 rounded-md',
            'border border-border-strong bg-surface px-3 py-1.5 text-text hover:border-text-faint',
            fieldDisabled,
            focusRing,
            props.className,
          )}
        >
          <DropdownLabel label={label} candidates={labelCandidates(props)} ref={labelRef} />
          <ChevronDown
            className="size-4 shrink-0 transition-transform group-data-[state=open]:rotate-180"
            aria-hidden
          />
        </DropdownMenu.Trigger>
      </Tooltip>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={popupSpacing.listOffset}
          collisionPadding={popupSpacing.windowPadding}
          // The room of a scroll bar is kept, so a long list does not squeeze its option names (Firefox, Safari).
          className="z-50 max-h-64 max-w-120 min-w-(--radix-dropdown-menu-trigger-width) overflow-y-auto [scrollbar-gutter:stable] rounded-md border border-border bg-surface shadow-lg"
        >
          {props.allLabel !== undefined && (
            <MenuCheckbox
              label="Select all"
              checked={selectAllState}
              onChange={() => props.onChange(selectAllState === true ? [] : options.map((o) => o.value))}
            />
          )}
          {options.map((option) => (
            <MenuCheckbox
              key={option.value}
              label={option.label}
              icon={option.icon}
              emphasized={option.emphasized}
              content={option.content}
              description={option.description}
              checked={value.includes(option.value)}
              disabled={option.disabled}
              onChange={(checked) =>
                props.onChange(
                  options
                    .filter((o) => (o.value === option.value ? checked : value.includes(o.value)))
                    .map((o) => o.value),
                )
              }
            />
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** One checkbox row of the menu; ticking it keeps the menu open. */
function MenuCheckbox({
  label,
  icon: Icon,
  emphasized,
  content,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  icon?: LucideIcon;
  emphasized?: boolean;
  content?: ReactNode;
  description?: string;
  checked: CheckedState;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <DropdownMenu.CheckboxItem
      checked={checked}
      disabled={disabled}
      onCheckedChange={(state) => onChange(state === true)}
      onSelect={(event) => event.preventDefault()}
      // Own content has icons with names of their own: the option is still named by its label.
      aria-label={content === undefined ? undefined : [label, description].filter(Boolean).join(' ')}
      className={classes(
        'font-body flex cursor-pointer items-center gap-2 px-3 py-2 text-text break-words outline-none select-none',
        'data-[highlighted]:bg-surface-muted data-[disabled]:pointer-events-none data-[disabled]:text-text-faint',
        emphasized && 'bg-surface-muted',
      )}
    >
      <CheckboxBox checked={checked} />
      {content === undefined && Icon && <Icon aria-hidden className="size-4 shrink-0 text-text-muted" />}
      {/* min-w-0 lets a long label wrap inside the list instead of widening it. */}
      {/* The description stands on the baseline of the label, also after own content with icons. */}
      <span className="flex min-w-0 items-baseline gap-2">
        {content === undefined ? (
          <span className="min-w-0">{label}</span>
        ) : (
          <OptionContent label={label} content={content} />
        )}
        {description && <span className="font-caption shrink-0 text-text-muted">{description}</span>}
      </span>
    </DropdownMenu.CheckboxItem>
  );
}
