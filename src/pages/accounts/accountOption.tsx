import type { AccountChoice } from '@services';
import type { SearchOption } from '../../components/base';
import { AccountLabel } from './AccountLabel';
import { accountText } from './accounts';

export function accountOption(account: AccountChoice, show: 'all' | 'account' = 'all'): SearchOption {
  const text = accountText(account);
  return {
    value: String(account.id),
    label: show === 'all' ? text : text.slice(`${account.institution_name} - `.length),
    content: (
      <AccountLabel
        institutionName={account.institution_name}
        institutionKind={account.institution_kind}
        name={account.name}
        currency={account.currency}
        accountNumber={account.account_number}
        iban={account.iban}
        show={show}
        inline
      />
    ),
    description: account.status === 'closed' ? 'Closed' : undefined,
  };
}
