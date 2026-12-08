import { useState } from 'react';
import { StartBalancesField } from '../../pages/accounts/StartBalancesField';
import type { StartBalanceLine } from '../../pages/accounts/start-balances';
import { Example, Section } from '../chrome';

const currencies = [
  { code: 'EUR', name: 'Euro' },
  { code: 'USD', name: 'US Dollar' },
  { code: 'UAH', name: 'Ukrainian Hryvnia' },
];

/** The block with its own state. */
function Block({
  start,
  accountCurrency = null,
  errors,
  disabled,
}: {
  start: StartBalanceLine[];
  accountCurrency?: string | null;
  errors?: Partial<Record<string, string>>;
  disabled?: boolean;
}) {
  const [lines, setLines] = useState(start);
  return (
    <div className="w-full max-w-xl">
      <StartBalancesField
        value={lines}
        onChange={setLines}
        accountCurrency={accountCurrency}
        currencies={currencies}
        errors={errors}
        disabled={disabled}
      />
    </div>
  );
}

const lines: StartBalanceLine[] = [
  { key: 0, date: '2023-06-01', amount: '1200', currency: 'EUR' },
  { key: 1, date: '2023-09-14', amount: '-300.5', currency: 'USD' },
];

/** The block Start Balances of the account dialog, in each of its states. */
export function StartBalancesPage() {
  return (
    <Section title="Start balances" className="flex-col items-stretch gap-8">
      <Example title="No start balances">
        <Block start={[]} />
      </Example>
      <Example title="Multi-currency account">
        <Block start={lines} />
      </Example>
      <Example title="Account with a currency">
        <Block start={[lines[0]]} accountCurrency="EUR" />
      </Example>
      <Example title="Errors">
        <Block
          start={[...lines, { key: 2, date: '', amount: '5', currency: 'EUR' }]}
          errors={{ '2.date': 'Date is required', '2.currency': 'Duplicate currency: EUR' }}
        />
      </Example>
      <Example title="Disabled">
        <Block start={lines} disabled />
      </Example>
    </Section>
  );
}
