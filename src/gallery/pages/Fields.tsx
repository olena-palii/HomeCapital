import { useState } from 'react';
import type { ReactNode } from 'react';
import {
  AmountInput,
  ColorField,
  ComboInput,
  DateField,
  FormRow,
  Select,
  TextArea,
  TextInput,
} from '../../components/base';
import { Section } from '../chrome';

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
    name: 'Text field with suggestions',
    value: 'Bank A',
    error: 'Name is required',
    // Type "ba" to see the list.
    render: (props) => (
      <ComboInput {...props} placeholder="Enter balance name..." suggestions={['Bank A', 'Bank B', 'Cash Wallet']} />
    ),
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

/** A color for the gallery's dice; the app asks the backend for one far from the colors in use. */
const randomColor = () =>
  `#${Math.floor(Math.random() * 0xffffff)
    .toString(16)
    .padStart(6, '0')}`;

/** 1 column at 480px, 2 columns at 720px, and 4 columns on a full canvas. */
const fieldGrid = 'grid w-full grid-cols-1 items-start gap-4 @xl:grid-cols-2 @4xl:grid-cols-4';

/** A field that keeps what the user enters. */
function FieldExample({ kind, state }: { kind: Kind; state: (typeof states)[number] }) {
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

/** Every form field grouped into its own section, adapting to the canvas width. */
export function FieldsPage() {
  const [color, setColor] = useState('#2563eb');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('EUR');

  return (
    <div className="flex flex-col gap-8">
      {kinds.map((kind) => (
        <Section key={kind.name} title={kind.name}>
          <div className={fieldGrid}>
            {states.map((state) => (
              <FieldExample key={state.name} kind={kind} state={state} />
            ))}
          </div>
        </Section>
      ))}

      <Section title="Color">
        <div className={fieldGrid}>
          <ColorField label="Color" value={color} onChange={setColor} />
          <ColorField
            label="Color with a random one"
            value={color}
            onChange={setColor}
            onRandom={() => setColor(randomColor())}
          />
          <ColorField label="Color disabled" value="#16a34a" onChange={() => {}} onRandom={() => {}} disabled />
        </div>
      </Section>

      <Section title="Fields in a row">
        <div className="w-full max-w-lg">
          <FormRow>
            <AmountInput label="Amount in a row" required value={amount} onChange={setAmount} placeholder="0.00" />
            <Select label="Currency in a row" required value={currency} onChange={setCurrency} options={currencies} />
          </FormRow>
          <FormRow tracks={['minmax(0, 1fr)', '8rem']}>
            <AmountInput label="Takes the room left" value={amount} onChange={setAmount} placeholder="0.00" />
            <Select label="Fixed width" value={currency} onChange={setCurrency} options={currencies} />
          </FormRow>
        </div>
      </Section>
    </div>
  );
}
