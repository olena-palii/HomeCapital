import type { ValueControl } from '../../components/data';
import { CurrencyValueSelect } from './CurrencyValueSelect';

/** True for the key of a currency field: `currency`, or one that ends in `_currency`. */
export const isCurrencyKey = (key: string) => key === 'currency' || key.endsWith('_currency');

/**
 * The control of a currency set by hand in an import, for a field the page has no dialog field of: a dropdown of
 * every currency, not a typed text.
 * @param label - the name of the field.
 */
export function currencyControl(label: string): ValueControl {
  return {
    start: '',
    render: ({ value, onChange }) => <CurrencyValueSelect label={label} value={value as string} onChange={onChange} />,
    text: (value) => (typeof value === 'string' ? value : ''),
  };
}
