import { classes } from '../../styles/classes';
import { FieldFrame } from './FieldFrame';
import { textField } from './field-styles';
import type { FieldProps } from './FieldFrame';

export type TextInputProps = FieldProps & {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
};

/** One-line text field of [user-interface.md 2.5](../../../docs/design/user-interface.md#25-form-fields). */
export function TextInput({
  label,
  required,
  error,
  disabled,
  'aria-label': name,
  info,
  value,
  onChange,
  placeholder,
}: TextInputProps) {
  return (
    <FieldFrame label={label} required={required} error={error} info={info}>
      {(control) => (
        <input
          {...control}
          className={textField(error, 'py-1.5')}
          aria-label={name}
          disabled={disabled}
          placeholder={placeholder}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </FieldFrame>
  );
}

/** Text area of [user-interface.md 2.5](../../../docs/design/user-interface.md#25-form-fields): three lines, longer text scrolls. */
export function TextArea({
  label,
  required,
  error,
  disabled,
  'aria-label': name,
  value,
  onChange,
  placeholder,
}: TextInputProps) {
  return (
    <FieldFrame label={label} required={required} error={error}>
      {(control) => (
        <textarea
          {...control}
          rows={3}
          className={classes(textField(error, 'py-2'), 'resize-none overflow-y-auto')}
          aria-label={name}
          disabled={disabled}
          placeholder={placeholder}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </FieldFrame>
  );
}
