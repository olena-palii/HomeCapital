import { useId } from 'react';
import { Switch as RadixSwitch } from 'radix-ui';
import { classes, focusRing } from '../../styles/classes';
import { Tooltip } from './Tooltip';

export type SwitchProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Visible label next to the switch; without it, `aria-label` names the switch. */
  label?: string;
  'aria-label'?: string;
  /** Tooltip shown on hover (works when disabled too). */
  tooltip?: string;
  disabled?: boolean;
  /** Layout only. */
  className?: string;
};

/** Compact pill toggle switch ([user-interface.md 2](../../../docs/design/user-interface.md#2-components)). */
export function Switch({ checked, onChange, label, 'aria-label': name, tooltip, disabled, className }: SwitchProps) {
  const id = useId();
  const control = (
    <RadixSwitch.Root
      id={id}
      aria-label={name}
      checked={checked}
      disabled={disabled}
      onCheckedChange={onChange}
      className={classes(
        'relative inline-flex h-4.5 w-8 shrink-0 cursor-pointer items-center rounded-full transition-colors',
        'data-[state=checked]:bg-success-light data-[state=checked]:hover:bg-success',
        'data-[state=unchecked]:bg-border-strong data-[state=unchecked]:hover:bg-border-hover',
        'disabled:pointer-events-none disabled:opacity-50',
        focusRing,
      )}
    >
      <RadixSwitch.Thumb className="block size-3.5 rounded-full bg-on-primary shadow-xs transition-transform data-[state=checked]:translate-x-4 data-[state=unchecked]:translate-x-0.5" />
    </RadixSwitch.Root>
  );

  // Wrap in a span when a tooltip is attached so hover still triggers when the switch itself is disabled.
  const trigger = tooltip ? (
    <Tooltip content={tooltip}>
      <span className="inline-flex">{control}</span>
    </Tooltip>
  ) : (
    control
  );

  return (
    <span className={classes('inline-flex items-center gap-2', className)}>
      {trigger}
      {label && (
        <label
          htmlFor={id}
          className={classes(
            'font-body cursor-pointer text-text select-none',
            disabled && 'pointer-events-none opacity-50',
          )}
        >
          {label}
        </label>
      )}
    </span>
  );
}
