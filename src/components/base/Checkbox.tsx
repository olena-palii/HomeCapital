import { useId } from 'react';
import { Checkbox as RadixCheckbox } from 'radix-ui';
import { CheckboxBox } from './CheckboxBox';
import type { CheckedState } from './CheckboxBox';
import { classes, focusRing } from '../../styles/classes';

export type CheckboxProps = {
  checked: CheckedState;
  onChange: (checked: boolean) => void;
  label?: string;
  'aria-label'?: string;
  disabled?: boolean;
  className?: string;
};

export function Checkbox({ checked, onChange, label, 'aria-label': name, disabled, className }: CheckboxProps) {
  const id = useId();
  return (
    <span className={classes('inline-flex items-center gap-2', disabled && 'opacity-50', className)}>
      <RadixCheckbox.Root
        id={id}
        aria-label={name}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(state) => onChange(state === true)}
        className={classes('flex cursor-pointer rounded-sm disabled:pointer-events-none', focusRing)}
      >
        <CheckboxBox checked={checked} />
      </RadixCheckbox.Root>
      {label && (
        <label htmlFor={id} className="font-body cursor-pointer text-text select-none">
          {label}
        </label>
      )}
    </span>
  );
}
