import { useState } from 'react';
import { MultiSelect, SearchMultiSelect, SearchSelect, Select } from '../../components/base';
import { Section } from '../chrome';

type Currency = 'EUR' | 'UAH' | 'USD' | 'CZK';
type Column = 'date' | 'amount' | 'category' | 'description';

const currencies = [
  { value: 'EUR' as const, label: 'EUR' },
  { value: 'UAH' as const, label: 'UAH' },
  { value: 'USD' as const, label: 'USD' },
  { value: 'CZK' as const, label: 'CZK', disabled: true, hint: 'Exchange rates for CZK are not downloaded yet.' },
];

const columns = [
  { value: 'date' as const, label: 'Date' },
  { value: 'amount' as const, label: 'Amount' },
  { value: 'category' as const, label: 'Category' },
  { value: 'description' as const, label: 'Description' },
];

const categories = [
  { value: 'food' as const, label: 'Food' },
  { value: 'home' as const, label: 'Household goods, repairs, and everything else for the apartment' },
];

/** Every currency of the searchable dropdowns, with its name. */
const namedCurrencies = [
  { value: 'EUR', label: 'EUR', description: 'Euro' },
  { value: 'USD', label: 'USD', description: 'US Dollar' },
  { value: 'UAH', label: 'UAH', description: 'Ukrainian Hryvnia' },
  { value: 'PLN', label: 'PLN', description: 'Polish Zloty' },
  { value: 'CZK', label: 'CZK', description: 'Czech Koruna' },
];

/** Single-select, multi-select, and searchable dropdowns. */
export function DropdownsPage() {
  const [currency, setCurrency] = useState<Currency | undefined>('EUR');
  const [empty, setEmpty] = useState<Currency | undefined>(undefined);
  const [visible, setVisible] = useState<Column[]>(['date', 'amount']);
  const [category, setCategory] = useState<'food' | 'home' | undefined>('home');
  const [searched, setSearched] = useState<string | undefined>('EUR');
  const [chosen, setChosen] = useState<string[]>(['USD', 'PLN']);

  return (
    <Section title="Dropdowns">
      <Select
        aria-label="Currency with a disabled option"
        value={currency}
        onChange={setCurrency}
        options={currencies}
        placeholder="Currency"
      />
      <Select value={empty} onChange={setEmpty} options={currencies} placeholder="Placeholder" />
      <MultiSelect
        value={visible}
        onChange={setVisible}
        options={columns}
        placeholder="Columns"
        allLabel="All columns"
      />
      <Select value={category} onChange={setCategory} options={categories} placeholder="Category" />
      <SearchSelect
        aria-label="Currency with search"
        value={searched}
        onChange={setSearched}
        options={namedCurrencies}
        searchPlaceholder="Search currency..."
      />
      <SearchMultiSelect
        aria-label="Currencies with search"
        value={chosen}
        onChange={setChosen}
        options={namedCurrencies}
        placeholder="All currencies"
        allLabel="All currencies"
        searchPlaceholder="Search currency..."
      />
      <Select
        aria-label="No options"
        value={undefined}
        onChange={() => {}}
        options={[]}
        placeholder="Select category..."
        emptyText="No categories"
      />
    </Section>
  );
}
