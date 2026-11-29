import type { AccountChoice } from '@services';
import type { SearchOption } from '../../components/base';
import { AccountLabel } from './AccountLabel';
import { accountText } from './accounts';

/**
 * The option of an account in a field or a filter: in the list the account as a table shows it, with Closed after a
 * closed account; the trigger and the search take its name as text.
 * @param account - the account.
 */
export function accountOption(account: AccountChoice): SearchOption {
  return {
    value: String(account.id),
    label: accountText(account),
    content: (
      <AccountLabel
        institutionName={account.institution_name}
        institutionKind={account.institution_kind}
        name={account.name}
        type={account.type}
        currency={account.currency}
        lastFour={account.last_four}
        inline
      />
    ),
    description: account.status === 'closed' ? 'Closed' : undefined,
  };
}
