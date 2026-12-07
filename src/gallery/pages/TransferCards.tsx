import type { AccountChoice } from '@services';
import { Button } from '../../components/base';
import { TransferCard } from '../../pages/transfers/TransferOtherSideDialog';
import { Section } from '../chrome';

/** An account of the examples. */
const account = (name: string, fields: Partial<AccountChoice> = {}): AccountChoice => ({
  id: 1,
  institution_id: 1,
  identifiers: [],
  institution_name: 'Monobank',
  institution_kind: 'bank',
  name,
  label: `Monobank - ${name}`,
  currency: null,
  type: 'account',
  last_four: null,
  status: 'active',
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
  ...fields,
});

const merge = (
  <Button variant="secondary" className="justify-self-end">
    Merge
  </Button>
);

/** The cards of Link Transfer: the transfer itself, then the transfers it can be merged with. */
export function TransferCardsPage() {
  return (
    <Section title="Transfer cards" className="items-stretch">
      <ul className="flex w-full max-w-lg flex-col gap-2">
        <TransferCard
          account={account('Black', { type: 'card', last_four: '1234' })}
          date="2026-11-20"
          amount="3,507.00 USD"
          description="Wire sent"
          action={<span className="font-caption justify-self-end text-text-muted">This transfer</span>}
        />
        <TransferCard account={account('White')} date="2026-11-21" amount="3,500.00 USD" action={merge} />
        <TransferCard
          account={account('Hryvnia', { currency: 'UAH' })}
          date="2026-11-22"
          amount="147,820.05 UAH"
          approx="3,507.00 USD"
          description="A long description of the money that arrived, which stands whole on as many lines as it takes"
          action={merge}
        />
        <TransferCard
          account={account('An account with a name too long for the card it stands in, cut where its place ends')}
          date="2026-11-23"
          amount="3,480.00 USD"
          action={merge}
        />
      </ul>
    </Section>
  );
}
