import { Plus, Trash2 } from 'lucide-react';
import { AmountInput, Button, DateField, IconButton, SearchSelect } from '../../components/base';
import { isBlankLine } from './start-balances';
import type { StartBalanceLine } from './start-balances';

const inLineWithInputsUnderLabels = 'mt-6';

type ErrorsBySentPlaceDotField = Partial<Record<string, string>>;

export type StartBalancesFieldProps = {
  value: StartBalanceLine[];
  onChange: (lines: StartBalanceLine[]) => void;
  errors?: ErrorsBySentPlaceDotField;
  disabled?: boolean;
  accountCurrency: string | null;
  currencies: { code: string; name: string }[];
};

export function StartBalancesField({
  value,
  onChange,
  errors = {},
  disabled = false,
  accountCurrency,
  currencies,
}: StartBalancesFieldProps) {
  const sentLines = value.filter((line) => !isBlankLine(line));
  const errorOf = (line: StartBalanceLine, field: string) => errors[`${sentLines.indexOf(line)}.${field}`];
  const change = (key: number, patch: Partial<StartBalanceLine>) =>
    onChange(value.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  const add = () =>
    onChange([
      ...value,
      { key: Math.max(-1, ...value.map((line) => line.key)) + 1, date: '', amount: '', currency: '' },
    ]);
  const options = currencies.map(({ code, name }) => ({ value: code, label: code, description: name }));

  return (
    <section aria-label="Start Balances" className="flex flex-col gap-3">
      <h3 className="font-label text-text">Start Balances</h3>
      {value.length === 0 && <p className="font-body text-text-faint">No start balances</p>}
      {value.map((line, index) => (
        <div
          key={line.key}
          role="group"
          aria-label={`Start balance ${index + 1}`}
          className="grid grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)_auto] items-start gap-4"
        >
          <DateField
            label="Date"
            required
            value={line.date}
            onChange={(date) => change(line.key, { date })}
            error={errorOf(line, 'date')}
            disabled={disabled}
          />
          <AmountInput
            label="Amount"
            required
            signed
            placeholder="0.00"
            value={line.amount}
            onChange={(amount) => change(line.key, { amount })}
            error={errorOf(line, 'amount')}
            disabled={disabled}
          />
          <SearchSelect
            label="Currency"
            required
            value={(accountCurrency ?? line.currency) || undefined}
            onChange={(currency) => change(line.key, { currency })}
            error={errorOf(line, 'currency')}
            disabled={disabled || accountCurrency !== null}
            options={options}
            placeholder="Select..."
            searchPlaceholder="Search currency..."
          />
          <IconButton
            icon={Trash2}
            label={`Remove start balance ${index + 1}`}
            className={inLineWithInputsUnderLabels}
            onClick={() => onChange(value.filter((other) => other.key !== line.key))}
            disabled={disabled}
          />
        </div>
      ))}
      <div>
        <Button
          variant="secondary"
          icon={Plus}
          onClick={add}
          disabled={disabled || (accountCurrency !== null && value.length > 0)}
        >
          Add Start Balance
        </Button>
      </div>
    </section>
  );
}
