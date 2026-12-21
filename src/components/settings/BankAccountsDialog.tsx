import { useState } from 'react';
import { Button, Dialog, DialogBody, DialogFooter, FormStack, MessageBox } from '../base';
import { BankAccountMappingForm } from './BankAccountMappingForm';
import { DO_NOT_SYNC, NEW_ACCOUNT, mappingsOf } from './bank-mapping';
import type { BankAppAccount, BankMapping, BankOffer, BankRowValue } from './bank-mapping';

export type BankLink = BankOffer & { account_id: number | null; sync_from: string | null };

export type BankAccountsDialogProps = {
  links: BankLink[];
  accounts: BankAppAccount[];
  institutionId: number;
  onSave: (mappings: BankMapping[]) => Promise<string | null>;
  importFromOf: (accountId: number | null) => Promise<string>;
  onClose: () => void;
};

export function BankAccountsDialog({
  links,
  accounts,
  institutionId,
  onSave,
  importFromOf,
  onClose,
}: BankAccountsDialogProps) {
  const [values, setValues] = useState<Record<string, BankRowValue>>(() =>
    Object.fromEntries(
      links.map((link) => [
        link.provider_account_id,
        {
          account: link.account_id === null ? DO_NOT_SYNC : String(link.account_id),
          sync_from: link.sync_from ?? link.suggested_from,
        },
      ]),
    ),
  );
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);

  const change = (id: string, patch: Partial<BankRowValue>) =>
    setValues((shown) => ({ ...shown, [id]: { ...shown[id], ...patch } }));

  const changeAccount = (id: string, account: string) => {
    change(id, { account });
    const chosen = account === NEW_ACCOUNT || account === DO_NOT_SYNC ? null : Number(account);
    void importFromOf(chosen).then(
      (sync_from) => change(id, { sync_from }),
      () => undefined,
    );
  };

  const save = () => {
    setBusy(true);
    void onSave(mappingsOf(links, values))
      .then((refused) => (refused ? setRefusal(refused) : onClose()))
      .finally(() => setBusy(false));
  };

  return (
    <Dialog title="Account mapping" size="wide" onClose={onClose}>
      <DialogBody>
        <FormStack>
          <BankAccountMappingForm
            offers={links}
            values={values}
            accounts={accounts}
            institutionId={institutionId}
            onAccountChange={changeAccount}
            onDateChange={(id, sync_from) => change(id, { sync_from })}
          />
          {refusal && <MessageBox kind="error">{refusal}</MessageBox>}
        </FormStack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="primary" disabled={busy} onClick={save}>
          Save
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
