import { useRef } from 'react';
import type { ReactNode } from 'react';
import { DropdownMenu } from 'radix-ui';
import { ChevronDown, X } from 'lucide-react';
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
  /**
   * Rows above the options that act on the whole choice, such as Default columns. One with `checked` is a mode that
   * stays on until it is switched off or the choice changes by hand.
   */
  presets?: readonly MultiSelectPreset[];
  /**
   * The trigger's own label for the choice, such as Default columns, in place of the one worked out from it; `labels`
   * are every one it can give, so the trigger keeps its width.
   */
  label?: { text: string | undefined; labels: readonly string[] };
  /**
   * An X in the trigger, as in a search field, that resets the choice: shown while `onClear` is given. Its room is
   * kept while it is not shown, so the trigger keeps its width.
   */
  clear?: { label: string; onClear?: () => void };
  /** Layout only. */
  className?: string;
};

/** A row of a `MultiSelect` that sets the whole choice. */
export type MultiSelectPreset = {
  label: string;
  /** For a mode: whether it is on. Without it the row is an action. */
  checked?: boolean;
  onSelect: () => void;
};

/**
 * Label of the trigger ([user-interface.md 2.1](../../../docs/design/user-interface.md#21-multi-select-dropdown)).
 * @returns the all label, the placeholder, the one chosen option's label, or "{N} selected".
 */
function triggerLabel<V extends string>({ value, options, placeholder, allLabel, label }: MultiSelectProps<V>): string {
  if (label?.text !== undefined) return label.text;
  if (value.length === 0) return placeholder;
  if (allLabel !== undefined && value.length === options.length) return allLabel;
  if (value.length === 1) return options.find((option) => option.value === value[0])?.label ?? placeholder;
  return selectedLabel(value.length);
}

function selectedLabel(count: number): string {
  return `${formatNumber(count, 0)} selected`;
}

/** Every label the trigger can show, so its width does not change with the choice. */
function labelCandidates<V extends string>({ options, placeholder, allLabel, label }: MultiSelectProps<V>): string[] {
  const counts = options.slice(2).map((_, i) => selectedLabel(i + 2));
  return [
    ...(label?.labels ?? []),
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
  const { clear } = props;
  const trigger = (
    <Tooltip content={label} disabled={!truncated}>
      <DropdownMenu.Trigger
        className={classes(
          'group font-body inline-flex max-w-60 cursor-pointer items-center justify-between gap-2 rounded-md',
          'border border-border-strong bg-surface px-3 py-1.5 text-text hover:border-text-faint',
          fieldDisabled,
          focusRing,
          !clear && props.className,
        )}
      >
        <DropdownLabel label={label} candidates={labelCandidates(props)} ref={labelRef} />
        {/* The room of the X, kept while it is not shown, so the trigger keeps its width. */}
        {clear && <span className="size-6 shrink-0" aria-hidden />}
        <ChevronDown className="size-4 shrink-0 transition-transform group-data-[state=open]:rotate-180" aria-hidden />
      </DropdownMenu.Trigger>
    </Tooltip>
  );
  return (
    <DropdownMenu.Root>
      {clear ? (
        // The X stands over the trigger, not in it: a button cannot hold another one.
        <span className={classes('relative inline-flex', props.className)}>
          {trigger}
          {clear.onClear && (
            <Tooltip content={clear.label}>
              <button
                type="button"
                aria-label={clear.label}
                onClick={clear.onClear}
                className={classes(
                  'absolute top-1/2 right-9 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center',
                  'rounded-sm text-text-faint hover:text-text',
                  focusRing,
                )}
              >
                <X className="size-4" aria-hidden />
              </button>
            </Tooltip>
          )}
        </span>
      ) : (
        trigger
      )}
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={popupSpacing.listOffset}
          collisionPadding={popupSpacing.windowPadding}
          // The room of a scroll bar is kept, so a long list does not squeeze its option names (Firefox, Safari).
          className="z-50 max-h-64 max-w-120 min-w-(--radix-dropdown-menu-trigger-width) overflow-y-auto [scrollbar-gutter:stable] rounded-md border border-border bg-surface shadow-lg"
        >
          {props.presets && props.presets.length > 0 && (
            <>
              {props.presets.map((preset) => (
                <PresetRow key={preset.label} preset={preset} />
              ))}
              <DropdownMenu.Separator className="my-1 h-px bg-border" />
            </>
          )}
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

/** A preset row: a mode with its checkbox, or an action; choosing it keeps the menu open. */
function PresetRow({ preset }: { preset: MultiSelectPreset }) {
  const rowClass = classes(
    'font-body flex cursor-pointer items-center gap-2 px-3 py-2 text-text outline-none select-none',
    'data-[highlighted]:bg-surface-muted',
  );
  if (preset.checked === undefined)
    return (
      <DropdownMenu.Item
        onSelect={(event) => {
          event.preventDefault();
          preset.onSelect();
        }}
        className={rowClass}
      >
        {preset.label}
      </DropdownMenu.Item>
    );
  return (
    <DropdownMenu.CheckboxItem
      checked={preset.checked}
      onCheckedChange={() => preset.onSelect()}
      onSelect={(event) => event.preventDefault()}
      className={rowClass}
    >
      <CheckboxBox checked={preset.checked} />
      {preset.label}
    </DropdownMenu.CheckboxItem>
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
