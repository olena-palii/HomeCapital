import { useEffect, useState } from 'react';
import { SearchSelect } from '../../components/base';
import { currencyChoices } from './currency-choices';

type CurrencyValueSelectProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
};

/**
 * A dropdown of every currency, searched by its code or name, for a currency set by hand in the import wizard when
 * the page has no dialog field for it. It loads the currencies itself.
 */
export function CurrencyValueSelect({ label, value, onChange }: CurrencyValueSelectProps) {
  const [currencies, setCurrencies] = useState<{ code: string; name: string }[]>([]);
  useEffect(() => {
    let live = true;
    void currencyChoices().then((choices) => {
      if (live) setCurrencies(choices);
    });
    return () => {
      live = false;
    };
  }, []);
  return (
    <SearchSelect
      label={label}
      value={value || undefined}
      onChange={onChange}
      options={currencies.map(({ code, name }) => ({ value: code, label: code, description: name }))}
      placeholder="Select currency..."
      searchPlaceholder="Search currency..."
    />
  );
}
