import { useState } from 'react';
import type { BalanceCheckRow } from '@services';
import {
  AmountInput,
  Button,
  DateField,
  Dialog,
  DialogBody,
  DialogFooter,
  FormRow,
  FormStack,
  MessageBox,
  TextInput,
} from '../../components/base';
import { topMessage, useSave } from '../../components/data';
import type { SaveErrors } from '../../components/data';
import { RowAccount } from './check';

/** What the dialog holds, as typed. */
export type WrittenBalanceValues = { date: string; original_amount: string; description: string };

export type AddWrittenBalanceDialogProps = {
  /** The row the balance is written for: its account and currency. */
  row: BalanceCheckRow;
  /** The date the dialog opens with. */
  date: string;
  /** Writes the balance; resolves to the errors to show, or `null` when written, when the caller closes the dialog. */
  onSave: (values: WrittenBalanceValues) => Promise<SaveErrors | null>;
  onClose: () => void;
};

/** Add Written Balance (user-interface.md 5.7): a date, an amount in the currency of the row, and a description. */
export function AddWrittenBalanceDialog({ row, date, onSave, onClose }: AddWrittenBalanceDialogProps) {
  const [values, setValues] = useState<WrittenBalanceValues>({ date, original_amount: '', description: '' });
  const { saving, message, fieldErrors: errors, save, clearError } = useSave(() => onSave(values));
  // An error of a value the dialog has no field for, such as the account, is told at the top.
  const top = topMessage(message, errors, Object.keys(values));
  const set = (field: keyof WrittenBalanceValues) => (value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    clearError(field);
  };
  return (
    <Dialog title="Add Written Balance" onClose={onClose} busy={saving}>
      <DialogBody>
        <FormStack>
          {top && <MessageBox kind="error">{top}</MessageBox>}
          <div className="flex items-center rounded-md border border-border bg-surface-subtle px-3 py-2 text-text">
            <RowAccount row={row} />
          </div>
          <FormRow>
            <div className="min-w-0 [&_div.w-36]:w-full">
              <DateField
                label="Date"
                required
                value={values.date}
                onChange={set('date')}
                error={errors.date}
                disabled={saving}
              />
            </div>
            <div className="min-w-0">
              <AmountInput
                label={`Amount (${row.currency})`}
                required
                signed
                value={values.original_amount}
                onChange={set('original_amount')}
                error={errors.original_amount}
                disabled={saving}
                placeholder="0.00"
              />
            </div>
          </FormRow>
          <TextInput
            label="Description"
            value={values.description}
            onChange={set('description')}
            error={errors.description}
            disabled={saving}
            placeholder="Optional note, e.g. Banking app balance"
          />
        </FormStack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button variant="primary" type="submit" onClick={() => void save()} disabled={saving}>
          {saving ? 'Saving...' : 'Add'}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
