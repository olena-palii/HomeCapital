import { classes } from '../../styles/classes';
import { FieldFrame } from './FieldFrame';
import { textField } from './field-styles';
import type { FieldProps } from './FieldFrame';

export type TextInputProps = FieldProps & {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  secret?: boolean;
};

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
  secret,
}: TextInputProps) {
  return (
    <FieldFrame label={label} required={required} error={error} info={info}>
      {(control) => (
        <input
          {...control}
          type={secret ? 'password' : 'text'}
          autoComplete={secret ? 'off' : undefined}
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
