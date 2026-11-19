import { filterAmount } from './amount';
import { useMask } from './useMask';
import { FieldFrame } from './FieldFrame';
import { textField } from './field-styles';
import type { TextInputProps } from './TextInput';

/**
 * Amount field of [user-interface.md 2.5](../../../docs/design/user-interface.md#25-form-fields): keeps only digits
 * and one decimal point.
 */
export function AmountInput({
  label,
  required,
  error,
  disabled,
  'aria-label': name,
  value,
  onChange,
  placeholder,
}: TextInputProps) {
  const masked = useMask(filterAmount, value, onChange);

  return (
    <FieldFrame label={label} required={required} error={error}>
      {(control) => (
        <input
          {...control}
          {...masked}
          className={textField(error, 'py-1.5', 'font-numeric')}
          aria-label={name}
          disabled={disabled}
          placeholder={placeholder}
          value={value}
        />
      )}
    </FieldFrame>
  );
}
