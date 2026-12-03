import { MultiSelect, ToggleGroup } from '../../components/base';

/** The most currencies a currency filter shows as buttons; more are a dropdown. */
const MAX_CURRENCY_BUTTONS = 4;

/**
 * The control of a currency filter: a toggle group while the currencies fit in a row, a dropdown past that. Neither
 * offers all of them at once.
 */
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
