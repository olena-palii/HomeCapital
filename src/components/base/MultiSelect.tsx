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

export type MultiSelectOption<V extends string> = SelectOption<V> &
  OptionMark & {
    description?: string;
  };

export type MultiSelectProps<V extends string> = {
  value: readonly V[];
  onChange: (values: V[]) => void;
  options: readonly MultiSelectOption<V>[];
  placeholder: string;
  allLabel?: string;
  presets?: readonly MultiSelectPreset[];
  label?: { text: string | undefined; labels: readonly string[] };
  clear?: { label: string; onClear?: () => void };
  className?: string;
};

export type MultiSelectPreset = {
  label: string;
  checked?: boolean;
  onSelect: () => void;
};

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

function everyTriggerLabelForStableWidth<V extends string>({
  options,
  placeholder,
  allLabel,
  label,
}: MultiSelectProps<V>): string[] {
  const counts = options.slice(2).map((_, i) => selectedLabel(i + 2));
  return [
    ...(label?.labels ?? []),
    placeholder,
    ...(allLabel === undefined ? [] : [allLabel]),
    ...options.map((option) => option.label),
    ...counts,
  ];
}

export function MultiSelect<V extends string>(props: MultiSelectProps<V>) {
  const { value, options } = props;
  const selectAllState: CheckedState =
    value.length === 0 ? false : value.length === options.length ? true : 'indeterminate';
  const label = triggerLabel(props);
  const labelRef = useRef<HTMLSpanElement>(null);
  const truncated = useIsTextCut(labelRef, label);
  const { clear } = props;
  const roomKeptForClear = <span className="size-6 shrink-0" aria-hidden />;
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
        <DropdownLabel label={label} candidates={everyTriggerLabelForStableWidth(props)} ref={labelRef} />
        {clear && roomKeptForClear}
        <ChevronDown className="size-4 shrink-0 transition-transform group-data-[state=open]:rotate-180" aria-hidden />
      </DropdownMenu.Trigger>
    </Tooltip>
  );
  return (
    <DropdownMenu.Root>
      {clear ? (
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
          className="z-50 max-h-64 max-w-120 min-w-(--radix-dropdown-menu-trigger-width) overflow-y-auto rounded-md border border-border bg-surface-elevated shadow-lg"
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

function PresetRow({ preset }: { preset: MultiSelectPreset }) {
  const rowClass = classes(
    'font-body flex cursor-pointer items-center gap-2 px-3 py-2 text-text outline-none select-none',
    'data-[highlighted]:bg-surface-subtle',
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
  const nameOverOwnContentIcons = content === undefined ? undefined : [label, description].filter(Boolean).join(' ');
  return (
    <DropdownMenu.CheckboxItem
      checked={checked}

      disabled={disabled}
      onCheckedChange={(state) => onChange(state === true)}
      onSelect={(event) => event.preventDefault()}
      aria-label={nameOverOwnContentIcons}
      className={classes(
        'font-body flex cursor-pointer items-center gap-2 px-3 py-2 text-text break-words outline-none select-none',
        'data-[highlighted]:bg-surface-subtle data-[disabled]:pointer-events-none data-[disabled]:text-text-faint',
        emphasized && 'bg-surface-muted',
      )}
    >
      <CheckboxBox checked={checked} />
      {content === undefined && Icon && <Icon aria-hidden className="size-4 shrink-0 text-text-muted" />}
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
