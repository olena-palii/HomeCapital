import { useState } from 'react';
import type { ReactNode } from 'react';
import { AmountInput, ColorField, DateField, FormRow, Select, TextArea, TextInput } from '../components/base';

const currencies = [
  { value: 'EUR', label: 'EUR' },
  { value: 'UAH', label: 'UAH' },
  { value: 'USD', label: 'USD' },
];

/** The states every field is shown in, with the value it starts with and its error. */
const states = [
  { name: 'empty', filled: false, error: undefined, disabled: false },
  { name: 'filled', filled: true, error: undefined, disabled: false },
  { name: 'with an error', filled: false, error: true, disabled: false },
  { name: 'disabled', filled: true, error: undefined, disabled: true },
] as const;

type Kind = {
  name: string;
  /** The value of a filled field. */
  value: string;
  /** The error text shown in the error state. */
  error: string;
  render: (props: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    error?: string;
    required?: boolean;
    disabled?: boolean;
  }) => ReactNode;
};

const kinds: Kind[] = [
  {
    name: 'Text field',
    value: 'Groceries',
    error: 'This field is required',
    render: (props) => <TextInput {...props} placeholder="Enter category name" />,
  },
  {
    name: 'Text area',
    value: 'Weekly shop at the market and the supermarket',
    error: 'Description must be 500 characters or less',
    render: (props) => <TextArea {...props} placeholder="Enter description..." />,
  },
  {
    name: 'Date',
    value: '2026-11-19',
    error: 'Date must be in YYYY-MM-DD format',
    render: (props) => <DateField {...props} />,
  },
  {
    name: 'Amount',
    value: '1234.50',
    error: 'Amount must be a valid non-negative decimal number',
    render: (props) => <AmountInput {...props} placeholder="0.00" />,
  },
  {
    name: 'Dropdown',
    value: 'EUR',
    error: 'This field is required',
    render: ({ value, onChange, ...props }) => (
      <Select
        {...props}
        value={value || undefined}
        onChange={onChange}
        options={currencies}
        placeholder="Select currency..."
      />
    ),
  },
];

/** A field that keeps what the user enters. */
function Example({ kind, state }: { kind: Kind; state: (typeof states)[number] }) {
  const [value, setValue] = useState(state.filled ? kind.value : '');
  return kind.render({
    label: `${kind.name} ${state.name}`,
    value,
    onChange: setValue,
    error: state.error ? kind.error : undefined,
    required: state.error,
    disabled: state.disabled,
  });
}

/** Every form field in every state, the color field, and two fields in a row. */
export function FieldExamples() {
  const [color, setColor] = useState('#2563eb');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('EUR');
  return (
    <div className="flex w-full flex-col gap-6">
      {kinds.map((kind) => (
        <div key={kind.name} className="grid grid-cols-4 items-start gap-4">
          {states.map((state) => (
            <Example key={state.name} kind={kind} state={state} />
          ))}
        </div>
      ))}
      <div className="grid grid-cols-4 items-start gap-4">
        <ColorField label="Color" value={color} onChange={setColor} />
        <ColorField label="Color disabled" value="#16a34a" onChange={() => {}} disabled />
        <div className="col-span-2">
          <FormRow>
            <AmountInput label="Amount in a row" required value={amount} onChange={setAmount} placeholder="0.00" />
            <Select label="Currency in a row" required value={currency} onChange={setCurrency} options={currencies} />
          </FormRow>
        </div>
      </div>
    </div>
  );
}
