export type BankOffer = {
  provider_account_id: string;
  kind: 'account' | 'jar' | 'multi';
  label: string;
  currency: string | null;
  iban?: string | null;
  suggested_account_id: number | null;
  suggested_from: string;
};

export type BankAppAccount = {
  id: number;
  name: string;
  institution_id: number;
  currency: string | null;
  iban?: string | null;
};

export const isUnsupported = (offer: Pick<BankOffer, 'kind' | 'currency'>): boolean =>
  offer.currency === null && offer.kind !== 'multi';

export type BankMapping = { provider_account_id: string; account_id: number | 'new' | null; sync_from: string };

export type BankRowValue = { account: string; sync_from: string };

export const NEW_ACCOUNT = 'new';
export const DO_NOT_SYNC = 'none';

export const accountsFor = (accounts: BankAppAccount[], institutionId: number | null, currency: string | null) =>
  accounts.filter((account) => account.institution_id === institutionId && (account.currency ?? currency) === currency);

const plainIban = (iban: string) => iban.replace(/\s/g, '').toUpperCase();

export type BankIbanNote = { kind: 'saved' | 'differs'; text: string };

export function ibanNoteOf(offer: BankOffer, account: BankAppAccount | undefined): BankIbanNote | null {
  if (!offer.iban || !account) return null;
  if (!account.iban) return { kind: 'saved', text: `IBAN ${offer.iban} will be saved to ${account.name}` };
  if (plainIban(account.iban) === plainIban(offer.iban)) return null;
  return { kind: 'differs', text: `${account.name} has another IBAN. Check that this is the same account` };
}

export function mappingsOf(offers: BankOffer[], values: Record<string, BankRowValue>): BankMapping[] {
  return offers
    .filter((offer) => !isUnsupported(offer))
    .map(({ provider_account_id }) => {
      const { account, sync_from } = values[provider_account_id];
      const account_id = account === DO_NOT_SYNC ? null : account === NEW_ACCOUNT ? NEW_ACCOUNT : Number(account);
      return { provider_account_id, account_id, sync_from };
    });
}
