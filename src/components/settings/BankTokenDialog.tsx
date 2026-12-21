import { useState } from 'react';
import { Button, Dialog, DialogBody, DialogFooter, FormStack, TextInput } from '../base';
import { bankProviderTexts } from './bank-texts';
import type { BankProviderId } from './bank-texts';

export type BankTokenDialogProps = {
  provider: BankProviderId;
  onSave: (token: string) => Promise<string | null>;
  onClose: () => void;
};

export function BankTokenDialog({ provider, onSave, onClose }: BankTokenDialogProps) {
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const texts = bankProviderTexts[provider];

  const save = () => {
    setBusy(true);
    setRefusal(null);
    void onSave(token)
      .then((refused) => (refused ? setRefusal(refused) : onClose()))
      .finally(() => setBusy(false));
  };

  return (
    <Dialog title="Change token" onClose={onClose}>
      <DialogBody>
        <FormStack>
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
        <Button variant="primary" type="submit" disabled={busy || !token.trim()} onClick={save}>
          Change
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
