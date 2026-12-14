import { useState } from 'react';
import {
  Banknote,
  Building,
  Building2,
  ChartPie,
  ChevronDown,
  CircleCheck,
  Gem,
  Landmark,
  Plus,
  Receipt,
  ScrollText,
  ShoppingBag,
  TrendingUp,
} from 'lucide-react';
import { ActionMenu, Button, MultiSelect, SearchMultiSelect, SearchSelect, Select } from '../../components/base';
import { Example, Section } from '../chrome';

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

/** Asset classes, each with its icon and what it holds; None has neither. */
const assetClasses = [
  { value: 'none' as const, label: 'None' },
  { value: 'bonds' as const, label: 'Bonds', description: 'Fixed income', icon: ScrollText },
  { value: 'reit' as const, label: 'REIT', description: 'Real estate', icon: Building },
  { value: 'commodities' as const, label: 'Commodities', description: 'Gold, oil, metals', icon: Gem },
  { value: 'equities' as const, label: 'Equities', description: 'Shares of companies', icon: ChartPie },
];

/** More shared proposals than fit in the window, A to Z. */
const sharedProposals = [
  ...Array.from({ length: 60 }, (_, n) => `Expense · Category ${String(n + 1).padStart(2, '0')}`),
  'Ignore',
];

/** Approve of the selection bar of Reconciliation with its menu. */
function ApproveMenu({ shared }: { shared: string[] }) {
  return (
    <ActionMenu
      items={['Sure proposals', ...shared].map((label) => ({ value: label, label }))}
      onSelect={() => {}}
      trigger={
        <Button variant="success" toolbar icon={CircleCheck}>
          Approve
          <ChevronDown className="size-4" aria-hidden />
        </Button>
      }
    />
  );
}

/** Every currency of the searchable dropdowns, with its name. */
const namedCurrencies = [
  { value: 'EUR', label: 'EUR', description: 'Euro' },
  { value: 'USD', label: 'USD', description: 'US Dollar' },
  { value: 'UAH', label: 'UAH', description: 'Ukrainian Hryvnia' },
  { value: 'PLN', label: 'PLN', description: 'Polish Zloty' },
  { value: 'CZK', label: 'CZK', description: 'Czech Koruna' },
];

/** Institutions with the icons of their kinds, the built-in Cash first, the last with a description. */
const institutions = [
  { value: '0', label: 'Cash', icon: Banknote },
  { value: '2', label: 'Interactive Brokers', icon: Building2 },
  { value: '1', label: 'Monobank', icon: Landmark },
  { value: '3', label: 'Old Bank', icon: Landmark, description: 'Closed' },
];

/** Single-select, multi-select, and searchable dropdowns. */
export function DropdownsPage() {
  const [currency, setCurrency] = useState<Currency | undefined>('EUR');
  const [empty, setEmpty] = useState<Currency | undefined>(undefined);
  const [visible, setVisible] = useState<Column[]>(['date', 'amount']);
  const [imports, setImports] = useState<string[]>([]);
  const [category, setCategory] = useState<'food' | 'home' | undefined>('home');
  const [assetClass, setAssetClass] = useState<(typeof assetClasses)[number]['value']>('bonds');
  const [searched, setSearched] = useState<string | undefined>('EUR');
  const [chosen, setChosen] = useState<string[]>(['USD', 'PLN']);
  const [institution, setInstitution] = useState<string | undefined>('0');
  const [held, setHeld] = useState<string[]>(['0']);
  const [found, setFound] = useState<string[]>(['1']);

  return (
    // One dropdown per row, each under the name of what it is.
    <Section title="Dropdowns" className="flex-col flex-nowrap items-start gap-6">
      <Example title="Single choice, with a disabled option that has a hint">
        <Select
          aria-label="Currency with a disabled option"
          value={currency}
          onChange={setCurrency}
          options={currencies}
          placeholder="Currency"
        />
      </Example>
      <Example title="Single choice, nothing chosen: the placeholder">
        <Select value={empty} onChange={setEmpty} options={currencies} placeholder="Placeholder" />
      </Example>
      <Example title="Single choice, a label longer than 240px: cut, whole in a tooltip">
        <Select value={category} onChange={setCategory} options={categories} placeholder="Category" />
      </Example>
      <Example title="Single choice, no options">
        <Select
          aria-label="No options"
          value={undefined}
          onChange={() => {}}
          options={[]}
          placeholder="Select category..."
          emptyText="No categories"
        />
      </Example>
      <Example title="Single choice, options with an icon and a description">
        <Select aria-label="Asset class" value={assetClass} onChange={setAssetClass} options={assetClasses} />
      </Example>
      <Example title="Single choice with search, options with a description">
        <SearchSelect
          aria-label="Currency with search"
          value={searched}
          onChange={setSearched}
          options={namedCurrencies}
          searchPlaceholder="Search currency..."
        />
      </Example>
      <Example title="Single choice with search, options with icons">
        <SearchSelect
          aria-label="Institution with icons"
          value={institution}
          onChange={setInstitution}
          options={institutions}
          searchPlaceholder="Search institution..."
        />
      </Example>
      <Example title="Multiple choice, with Select all">
        <MultiSelect
          value={visible}
          onChange={setVisible}
          options={columns}
          placeholder="Columns"
          allLabel="All columns"
        />
      </Example>
      <Example title="Multiple choice, options with icons">
        <MultiSelect
          value={held}
          onChange={setHeld}
          options={institutions}
          placeholder="All institutions"
          allLabel="All institutions"
        />
      </Example>
      <Example title="Multiple choice with search, options with a description">
        <SearchMultiSelect
          aria-label="Currencies with search"
          value={chosen}
          onChange={setChosen}
          options={namedCurrencies}
          placeholder="All currencies"
          allLabel="All currencies"
          searchPlaceholder="Search currency..."
        />
      </Example>
      <Example title="Multiple choice with search, options with a time at the right">
        <SearchMultiSelect
          aria-label="Statements with times"
          value={imports}
          onChange={setImports}
          options={[
            { value: '3', label: 'monobank-april.csv', aside: ['2026-04-02', '09:15'] },
            {
              value: '2',
              label: 'wise-statement-of-every-account-for-the-whole-first-quarter-of-2026-with-pending-payments.csv',
              aside: ['2026-03-31', '18:40'],
            },
            { value: '1', label: 'monobank-march.csv', aside: ['2026-03-31', '18:32'] },
          ]}
          placeholder="All statements"
          allLabel="All statements"
          searchPlaceholder="Search statement..."
        />
      </Example>
      <Example title="Multiple choice with search, options with icons">
        <SearchMultiSelect
          aria-label="Institutions with icons and search"
          value={found}
          onChange={setFound}
          options={institutions}
          placeholder="All institutions"
          allLabel="All institutions"
          searchPlaceholder="Search institution..."
        />
      </Example>
      <Example title="Action menu">
        <ActionMenu
          items={[
            { value: 'expense', label: 'Expense', icon: ShoppingBag },
            { value: 'income', label: 'Income', icon: TrendingUp },
            { value: 'tax', label: 'Tax', icon: Receipt },
          ]}
          onSelect={() => {}}
          trigger={
            <Button variant="secondary" icon={Plus}>
              New record
              <ChevronDown className="size-4" aria-hidden />
            </Button>
          }
        />
      </Example>
      <Example title="Approve of a selection: Sure proposals alone">
        <ApproveMenu shared={[]} />
      </Example>
      <Example title="Approve of a selection: a long list of shared proposals scrolls">
        <ApproveMenu shared={sharedProposals} />
      </Example>
    </Section>
  );
}
