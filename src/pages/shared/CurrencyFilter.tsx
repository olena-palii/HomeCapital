import { MultiSelect, ToggleGroup } from '../../components/base';

const MAX_CURRENCY_BUTTONS = 4;

export function CurrencyFilter({
  value,
  onChange,
  currencies,
}: {
  value: string[];
  onChange: (value: string[]) => void;
  currencies: readonly string[];
}) {
  const options = currencies.map((code) => ({ value: code, label: code }));
  return currencies.length > MAX_CURRENCY_BUTTONS ? (
    <MultiSelect value={value} onChange={onChange} options={options} placeholder="Any currency" />
  ) : (
    <ToggleGroup type="multiple" value={value} onChange={onChange} options={options} />
  );
}
