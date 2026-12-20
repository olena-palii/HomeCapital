import type { ValueControl } from '../../components/data';
import { CurrencyValueSelect } from './CurrencyValueSelect';

export const isCurrencyKey = (key: string) => key === 'currency' || key.endsWith('_currency');

export function currencyControl(label: string): ValueControl {
  return {
    start: '',
    render: ({ value, onChange }) => <CurrencyValueSelect label={label} value={value as string} onChange={onChange} />,
    text: (value) => (typeof value === 'string' ? value : ''),
  };
}
