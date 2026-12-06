import { useRef } from 'react';
import type { ReactNode } from 'react';
import { Select as RadixSelect } from 'radix-ui';
import { ChevronDown } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { DropdownLabel } from './DropdownLabel';
import { useIsTextCut } from './useIsTextCut';
import { classes, focusRing } from '../../styles/classes';
import { popupSpacing } from '../../styles/popups';
import { Tooltip } from './Tooltip';
import { FieldFrame } from './FieldFrame';
import { fieldBorder } from './field-styles';
import type { FieldProps } from './FieldFrame';

export type SelectOption<V extends string> = {
  value: V;
  label: string;
  disabled?: boolean;
  /** Shown in a tooltip on hover of the option, for example why it is disabled. */
  hint?: string;
  /** Shown muted after the label in the list only, such as what an asset class holds. */
  description?: string;
  /** Shown before the label in the list only, such as the icon of a type. */
  icon?: LucideIcon;
  /** Shown as three color dots before the label in the list only, such as a theme's preview colors. */
  swatch?: readonly [string, string, string];
};

/** How an option of a dropdown list may stand out; `MultiSelect` and `SearchSelect` options take it. */
export type OptionMark = {
  /** Shown before the label in the list only, such as the kind of an institution. */
  icon?: LucideIcon;
  /** The row stands out on `surface-muted`, such as the built-in Cash. */
  emphasized?: boolean;
  /**
   * Shown in the list in place of the icon and the label, such as an account with its icons. The label still names
   * the option, shows in the trigger, and is what the search looks at.
   */
  content?: ReactNode;
};

export type SelectProps<V extends string> = Omit<FieldProps, 'className'> & {
  /** The chosen value; `undefined` shows the placeholder. */
  value: V | undefined;
  onChange: (value: V) => void;
  options: readonly SelectOption<V>[];
  placeholder?: string;
  /** Shown in the list while there are no options, such as "No categories"; "No options" when not given. */
  emptyText?: string;
  /** Layout only. */
  className?: string;
};

/**
 * Single-select dropdown of [user-interface.md 2](../../../docs/design/user-interface.md#2-components). The trigger is
 * as wide as its longest label, up to 240px; a cut label is shown whole in a tooltip.
 */
export function Select<V extends string>({
  label: fieldLabel,
  required,
  error,
  'aria-label': name,
  value,
  onChange,
  options,
  placeholder,
  emptyText = 'No options',
  disabled,
  className,
}: SelectProps<V>) {
  const selected = options.find((option) => option.value === value);
  const label = selected?.label ?? placeholder ?? '';
  const labelRef = useRef<HTMLSpanElement>(null);
  const truncated = useIsTextCut(labelRef, label);
  const candidates = [...(placeholder ? [placeholder] : []), ...options.map((option) => option.label)];
  const labelElement = <DropdownLabel label={label} candidates={candidates} ref={labelRef} />;
  return (
    <FieldFrame label={fieldLabel} required={required} error={error}>
      {(control) => (
        <RadixSelect.Root value={value ?? ''} onValueChange={(v) => onChange(v as V)} disabled={disabled}>
          <Tooltip content={label} disabled={!truncated}>
            <RadixSelect.Trigger
              {...control}
              aria-label={name}
              className={classes(
                'group font-body inline-flex cursor-pointer items-center justify-between gap-2 rounded-md',
                // In a form the field fills its place; elsewhere it is as wide as its longest label, up to 240px.
                fieldLabel ? 'w-full' : 'max-w-60',
                'bg-surface px-3 py-1.5 text-text',
                fieldBorder(error),
                'data-[placeholder]:text-text-faint disabled:pointer-events-none disabled:opacity-50',
                focusRing,
                className,
              )}
            >
              {/* Radix shows `placeholder` while there is no value and the children otherwise: the same label in both.
              No asChild: Radix wraps the label in a fragment, which cannot take the props asChild passes. */}
              <span className="flex min-w-0 items-center gap-2">
                {selected?.swatch && <SwatchPreview colors={selected.swatch} />}
                <RadixSelect.Value className="flex min-w-0" placeholder={labelElement}>
                  {labelElement}
                </RadixSelect.Value>
              </span>
              <RadixSelect.Icon className="shrink-0">
                <ChevronDown className="size-4 transition-transform group-data-[state=open]:rotate-180" aria-hidden />
              </RadixSelect.Icon>
            </RadixSelect.Trigger>
          </Tooltip>
          <RadixSelect.Portal>
            <RadixSelect.Content
              position="popper"
              sideOffset={popupSpacing.listOffset}
              collisionPadding={popupSpacing.windowPadding}
              className="z-50 max-h-64 max-w-80 min-w-(--radix-select-trigger-width) overflow-hidden rounded-md border border-border bg-surface-elevated shadow-lg"
            >
              <RadixSelect.Viewport>
                {options.length === 0 && (
                  <div className="font-body px-3 py-2 text-text-muted select-none">{emptyText}</div>
                )}
                {options.map((option) => (
                  <Tooltip key={option.value} content={option.hint} disabled={!option.hint}>
                    <RadixSelect.Item
                      value={option.value}
                      disabled={option.disabled}
                      // The label names the option; the description is read after it.
                      aria-label={option.description ? option.label : undefined}
                      aria-description={option.description}
                      className={classes(
                        'font-body cursor-pointer px-3 py-2 text-text break-words outline-none select-none',
                        (option.description || option.icon || option.swatch) && 'flex items-baseline gap-2',
                        'data-[highlighted]:bg-surface-subtle',
                        // Not by `data-state`: the tooltip around the option writes its own state there.
                        option.value === value && 'font-bold',
                        // A disabled option keeps pointer events, so its hint shows; Radix does not pick it.
                        'data-[disabled]:cursor-default data-[disabled]:text-text-faint',
                      )}
                    >
                      {option.icon && (
                        <option.icon aria-hidden className="size-4 shrink-0 self-center text-text-muted" />
                      )}
                      {option.swatch && <SwatchPreview colors={option.swatch} />}
                      <RadixSelect.ItemText>{option.label}</RadixSelect.ItemText>
                      {option.description && (
                        <span className="font-caption font-normal text-text-muted">{option.description}</span>
                      )}
                    </RadixSelect.Item>
                  </Tooltip>
                ))}
              </RadixSelect.Viewport>
            </RadixSelect.Content>
          </RadixSelect.Portal>
        </RadixSelect.Root>
      )}
    </FieldFrame>
  );
}

/** Three-stripe color preview chip shown next to a theme option label. */
function SwatchPreview({ colors }: { colors: readonly [string, string, string] }) {
  return (
    <span
      aria-hidden
      className="inline-flex h-4 w-9 shrink-0 self-center overflow-hidden rounded-sm border border-border-strong"
    >
      {colors.map((color, index) => (
        <span key={index} className="h-full flex-1" style={{ backgroundColor: color }} />
      ))}
    </span>
  );
}
