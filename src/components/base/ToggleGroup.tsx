import { useContext } from 'react';
import type { ReactNode } from 'react';
import { ToggleGroup as RadixToggleGroup } from 'radix-ui';
import { FieldLabelHidden } from './field-label';
import type { SelectOption } from './Select';
import { classes, focusRingInside } from '../../styles/classes';
import { Tooltip } from './Tooltip';

type Common<V extends string> = {
  options: readonly SelectOption<V>[];
  /** The visible label above the buttons, which also names them as a group: a field of a form. */
  label?: string;
  /** Adds `*` after the label. */
  required?: boolean;
  /** The buttons take the whole width of their place, each an equal part of it. */
  stretch?: boolean;
  /** Each button shows the icon of its option alone; the label names it and is its tooltip. Every option has an icon. */
  iconOnly?: boolean;
  /** Layout only. */
  className?: string;
};

export type ToggleGroupProps<V extends string> = Common<V> &
  (
    | { type: 'single'; value: V; onChange: (value: V) => void }
    | { type: 'multiple'; value: readonly V[]; onChange: (values: V[]) => void }
  );

const groupClass = 'inline-flex divide-x divide-border-strong overflow-hidden rounded-sm border border-border-strong';

const itemClass = classes(
  'font-label cursor-pointer px-3 py-1 bg-surface text-text',
  'data-[state=on]:bg-primary data-[state=on]:text-on-primary',
  'disabled:pointer-events-none disabled:opacity-50',
  focusRingInside,
);

/** Row of joined buttons with a single or a multiple choice ([user-interface.md 2](../../../docs/design/user-interface.md#2-components)). */
export function ToggleGroup<V extends string>(props: ToggleGroupProps<V>) {
  const { label, required, stretch, iconOnly } = props;
  const labelHidden = useContext(FieldLabelHidden);
  /** Puts the label above the buttons; a group without one is the buttons alone. */
  const framed = (group: ReactNode) =>
    label ? (
      <div
        role="group"
        aria-label={label}
        className={classes('flex flex-col gap-1', stretch ? 'items-stretch' : 'items-start')}
      >
        {!labelHidden && (
          <span aria-hidden className="font-label text-text">
            {required ? `${label} *` : label}
          </span>
        )}
        {group}
      </div>
    ) : (
      group
    );
  const items = props.options.map((option) => {
    const Icon = iconOnly ? option.icon : undefined;
    return (
      <RadixToggleGroup.Item
        key={option.value}
        value={option.value}
        disabled={option.disabled}
        aria-label={Icon ? option.label : undefined}
        className={classes(itemClass, stretch && 'flex-1 text-center', Icon && 'p-0')}
      >
        {Icon ? (
          // The tooltip is on what the button holds: on the button itself it would take over its pressed state.
          <Tooltip content={option.label}>
            <span className="flex px-2 py-1.5">
              <Icon className="size-4" aria-hidden />
            </span>
          </Tooltip>
        ) : (
          option.label
        )}
      </RadixToggleGroup.Item>
    );
  });

  if (props.type === 'single') {
    const { onChange } = props;
    return framed(
      <RadixToggleGroup.Root
        type="single"
        value={props.value}
        // Radix sends '' when the selected button is clicked again; a single group always keeps its value.
        onValueChange={(v) => v && onChange(v as V)}
        className={classes(groupClass, stretch && 'flex w-full', props.className)}
      >
        {items}
      </RadixToggleGroup.Root>,
    );
  }

  const { onChange } = props;
  return framed(
    <RadixToggleGroup.Root
      type="multiple"
      value={[...props.value]}
      onValueChange={(vs) => onChange(vs as V[])}
      className={classes(groupClass, stretch && 'flex w-full', props.className)}
    >
      {items}
    </RadixToggleGroup.Root>,
  );
}
