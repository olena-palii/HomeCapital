import { filterAmount, filterSignedAmount } from './amount';
import { useMask } from './useMask';
import { FieldFrame } from './FieldFrame';
import { textField } from './field-styles';
import type { TextInputProps } from './TextInput';

export type AmountInputProps = TextInputProps & {
  signed?: boolean;
};

export function AmountInput({
  label,
  required,
  error,
  disabled,
  'aria-label': name,
  value,
  onChange,
  placeholder,
  signed = false,
}: AmountInputProps) {
  const masked = useMask(signed ? filterSignedAmount : filterAmount, value, onChange);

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
