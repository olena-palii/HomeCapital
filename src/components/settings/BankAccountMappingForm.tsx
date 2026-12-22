import { DateField, MessageBox, Select } from '../base';
import { DO_NOT_SYNC, NEW_ACCOUNT, accountsFor, ibanNoteOf, isUnsupported } from './bank-mapping';
import type { BankAppAccount, BankOffer, BankRowValue } from './bank-mapping';

export type BankAccountMappingFormProps = {
  offers: BankOffer[];
  values: Record<string, BankRowValue>;
  accounts: BankAppAccount[];
  institutionId: number | null;
  onAccountChange: (providerAccountId: string, account: string) => void;
  onDateChange: (providerAccountId: string, date: string) => void;
};

export function BankAccountMappingForm({
  offers,
  values,
  accounts,
  institutionId,
  onAccountChange,
  onDateChange,
}: BankAccountMappingFormProps) {
  return (
    <ul className="divide-y divide-border rounded-lg border border-border">
      {offers.map((offer) => {
        const id = offer.provider_account_id;
        const unsupported = isUnsupported(offer);
        const value = values[id];
        const options = [
          ...accountsFor(accounts, institutionId, offer.currency).map((account) => ({
            value: String(account.id),
            label: account.name,
          })),
          { value: NEW_ACCOUNT, label: 'New account' },
          { value: DO_NOT_SYNC, label: 'Do not sync' },
        ];
        const note = unsupported
          ? null
          : ibanNoteOf(
              offer,
              accounts.find((account) => String(account.id) === value.account),
            );
        return (
          <li key={id}>
            <div role="group" aria-label={offer.label} className="flex flex-col gap-2 px-4 py-3">
              <p className="font-label text-text">
                {offer.label}
                {offer.currency && <span className="font-caption text-text-muted"> {offer.currency}</span>}
              </p>
              <div className="flex flex-wrap items-end gap-4">
                <div className="min-w-48 flex-1">
                  <Select
                    label="Account"
                    disabled={unsupported}
                    value={unsupported ? DO_NOT_SYNC : value.account}
                    onChange={(account) => onAccountChange(id, account)}
                    options={options}
                  />
                </div>
                <DateField
                  label="Import from"
                  disabled={unsupported}
                  value={value.sync_from}
                  onChange={(date) => onDateChange(id, date)}
                />
              </div>
              {note?.kind === 'saved' && <p className="font-caption text-text-muted">{note.text}</p>}
              {note?.kind === 'differs' && <MessageBox kind="warning">{note.text}</MessageBox>}
              {unsupported && <p className="font-caption text-text-muted">Currency is not supported</p>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
