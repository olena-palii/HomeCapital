import { useState } from 'react';
import { Button, Dialog, DialogBody, DialogFooter, FormStack, MessageBox, Select, TextInput } from '../base';
import { BankAccountMappingForm } from './BankAccountMappingForm';
import { DO_NOT_SYNC, NEW_ACCOUNT, accountsFor, isUnsupported, mappingsOf } from './bank-mapping';
import type { BankAppAccount, BankMapping, BankOffer, BankRowValue } from './bank-mapping';
import { bankProviderTexts } from './bank-texts';
import type { BankProviderId } from './bank-texts';

export type BankDraftView = { draft: string; client_name: string; accounts: BankOffer[] };

export type BankCheckOutcome = { ok: true; draft: BankDraftView } | { ok: false; refusal: string };

export type BankChoice = { institution_id: number | null; accounts: BankMapping[] };

export type ConnectBankDialogProps = {
  institutions: { id: number; name: string }[];
  accounts: BankAppAccount[];
  onCheck: (provider: BankProviderId, token: string) => Promise<BankCheckOutcome>;
  onConnect: (draft: string, choice: BankChoice) => Promise<string | null>;
  importFromOf: (provider: BankProviderId, accountId: number | null) => Promise<string>;
  onClose: () => void;
};

const providers = Object.keys(bankProviderTexts) as BankProviderId[];

const NEW_INSTITUTION = 'new';

function rowsOf(offers: BankOffer[], accounts: BankAppAccount[], institutionId: number | null) {
  const taken = new Set<number>();
  return Object.fromEntries(
    offers.map((offer): [string, BankRowValue] => {
      const suggested = accountsFor(accounts, institutionId, offer.currency).find(
        (account) => account.id === offer.suggested_account_id && !taken.has(account.id),
      );
      if (suggested) taken.add(suggested.id);
      const account =
        offer.kind === 'jar' || isUnsupported(offer) ? DO_NOT_SYNC : suggested ? String(suggested.id) : NEW_ACCOUNT;
      return [offer.provider_account_id, { account, sync_from: offer.suggested_from }];
    }),
  );
}

export function ConnectBankDialog({
  institutions,
  accounts,
  onCheck,
  onConnect,
  importFromOf,
  onClose,
}: ConnectBankDialogProps) {
  const [provider, setProvider] = useState<BankProviderId>(providers[0]);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [draft, setDraft] = useState<BankDraftView | null>(null);
  const [institution, setInstitution] = useState(NEW_INSTITUTION);
  const [values, setValues] = useState<Record<string, BankRowValue>>({});
  const institutionId = institution === NEW_INSTITUTION ? null : Number(institution);

  const change = (id: string, patch: Partial<BankRowValue>) =>
    setValues((shown) => ({ ...shown, [id]: { ...shown[id], ...patch } }));

  const changeAccount = (id: string, account: string) => {
    change(id, { account });
    const chosen = account === NEW_ACCOUNT || account === DO_NOT_SYNC ? null : Number(account);
    void importFromOf(provider, chosen).then(
      (sync_from) => change(id, { sync_from }),
      () => undefined,
    );
  };

  const showAccounts = (found: BankDraftView, title: string) => {
    const suggested = accounts.find((account) =>
      found.accounts.some((offer) => offer.suggested_account_id === account.id),
    );
    const named = institutions.find((bank) => bank.name.toLowerCase() === title.toLowerCase());
    const chosen = institutions.find((bank) => bank.id === suggested?.institution_id) ?? named;
    setDraft(found);
    setInstitution(chosen ? String(chosen.id) : NEW_INSTITUTION);
    setValues(rowsOf(found.accounts, accounts, chosen?.id ?? null));
  };

  const run = (work: () => Promise<void>) => {
    setBusy(true);
    setRefusal(null);
    void work()
      .catch((error: unknown) => setRefusal(error instanceof Error ? error.message : String(error)))
      .finally(() => setBusy(false));
  };

  const check = (chosen: BankProviderId) =>
    run(async () => {
      const outcome = await onCheck(chosen, token);
      if (!outcome.ok) return setRefusal(outcome.refusal);
      setToken('');
      showAccounts(outcome.draft, bankProviderTexts[chosen].title);
    });

  const connect = (found: BankDraftView) =>
    run(async () => {
      const refused = await onConnect(found.draft, {
        institution_id: institutionId,
        accounts: mappingsOf(found.accounts, values),
      });
      if (refused) return setRefusal(refused);
      onClose();
    });

  const texts = bankProviderTexts[provider];

  if (!draft)
    return (
      <Dialog title="Connect a bank" onClose={onClose}>
        <DialogBody>
          <FormStack>
            <Select
              label="Bank"
              value={provider}
              onChange={(chosen) => {
                setProvider(chosen);
                setToken('');
                setRefusal(null);
              }}
              options={providers.map((id) => ({ value: id, label: bankProviderTexts[id].title }))}
            />
            <p className="font-body text-text">
              Get the token at <span className="font-numeric select-all">{texts.tokenUrl}</span>
            </p>
            <TextInput label={texts.tokenName} value={token} onChange={setToken} error={refusal ?? undefined} secret />
          </FormStack>
        </DialogBody>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" disabled={busy || !token.trim()} onClick={() => check(provider)}>
            Check
          </Button>
        </DialogFooter>
      </Dialog>
    );

  const named = institutions.some((bank) => bank.name.toLowerCase() === texts.title.toLowerCase());
  const institutionOptions = [
    ...institutions.map((bank) => ({ value: String(bank.id), label: bank.name })),
    ...(named ? [] : [{ value: NEW_INSTITUTION, label: `New: ${texts.title}` }]),
  ];

  return (
    <Dialog title="Connect a bank" size="wide" onClose={onClose}>
      <DialogBody>
        <FormStack>
          <Select
            label="Institution"
            value={institution}
            onChange={(chosen) => {
              setInstitution(chosen);
              setValues(rowsOf(draft.accounts, accounts, chosen === NEW_INSTITUTION ? null : Number(chosen)));
            }}
            options={institutionOptions}
          />
          <BankAccountMappingForm
            offers={draft.accounts}
            values={values}
            accounts={accounts}
            institutionId={institutionId}
            onAccountChange={changeAccount}
            onDateChange={(id, sync_from) => change(id, { sync_from })}
          />
          <p className="font-caption text-text-muted">A first import takes about a minute per account and month.</p>
          {refusal && <MessageBox kind="error">{refusal}</MessageBox>}
        </FormStack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="primary" disabled={busy} onClick={() => connect(draft)}>
          Connect
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
