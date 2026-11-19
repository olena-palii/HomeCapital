import { useState } from 'react';
import {
  AmountInput,
  Button,
  Checkbox,
  DateField,
  Dialog,
  DialogBody,
  DialogFooter,
  FormRow,
  FormStack,
  Select,
  TextArea,
} from '../components/base';

type Example = 'form' | 'confirm' | 'long';

/** Buttons that open one example of each kind of dialog. */
export function DialogExamples() {
  const [open, setOpen] = useState<Example | null>(null);
  const close = () => setOpen(null);

  return (
    <>
      <Button variant="secondary" size="wide" onClick={() => setOpen('form')}>
        Form dialog
      </Button>
      <Button variant="secondary" size="wide" onClick={() => setOpen('confirm')}>
        Dialog without fields
      </Button>
      <Button variant="secondary" size="wide" onClick={() => setOpen('long')}>
        Long dialog
      </Button>

      {open === 'form' && <FormExample onClose={close} />}
      {open === 'confirm' && (
        <Dialog title="Confirm Deletion" onClose={close}>
          <DialogBody>
            <p>
              Are you sure you want to delete <strong>2 selected records</strong>? This action cannot be undone.
            </p>
          </DialogBody>
          <DialogFooter>
            <Button variant="secondary" onClick={close}>
              Cancel
            </Button>
            <Button variant="danger" onClick={close}>
              Delete
            </Button>
          </DialogFooter>
        </Dialog>
      )}
      {open === 'long' && (
        <Dialog title="Import from CSV" onClose={close}>
          <DialogBody>
            <div className="flex flex-col gap-2">
              {Array.from({ length: 40 }, (_, i) => (
                <p key={i}>Column {i + 1}</p>
              ))}
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="secondary" onClick={close}>
              Back
            </Button>
            <Button variant="primary" type="submit" onClick={close}>
              Next
            </Button>
          </DialogFooter>
        </Dialog>
      )}
    </>
  );
}

/** Add Expense with its fields as the Expenses page lays them out; Save is busy for 2 seconds, then closes. */
function FormExample({ onClose }: { onClose: () => void }) {
  const [date, setDate] = useState('2026-11-19');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<string>('EUR');
  const [category, setCategory] = useState<string | undefined>(undefined);
  const [mandatory, setMandatory] = useState(false);
  const [regular, setRegular] = useState(false);
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const save = () => {
    setSaving(true);
    setTimeout(onClose, 2000);
  };

  return (
    <Dialog title="Add Expense" onClose={onClose} busy={saving}>
      <DialogBody>
        <FormStack>
          <DateField label="Date" required value={date} onChange={setDate} disabled={saving} />
          <FormRow>
            <AmountInput
              label="Amount"
              required
              value={amount}
              onChange={setAmount}
              placeholder="0.00"
              disabled={saving}
            />
            <Select
              label="Currency"
              required
              value={currency}
              onChange={setCurrency}
              disabled={saving}
              options={[
                { value: 'EUR', label: 'EUR' },
                { value: 'UAH', label: 'UAH' },
                { value: 'USD', label: 'USD' },
                { value: 'CZK', label: 'CZK' },
              ]}
            />
          </FormRow>
          <Select
            label="Category"
            required
            value={category}
            onChange={setCategory}
            disabled={saving}
            placeholder="Select category..."
            options={[
              { value: 'food', label: 'Food' },
              { value: 'home', label: 'Home' },
            ]}
          />
          <FormRow>
            <Checkbox checked={mandatory} onChange={setMandatory} label="Mandatory" disabled={saving} />
            <Checkbox checked={regular} onChange={setRegular} label="Regular" disabled={saving} />
          </FormRow>
          <TextArea
            label="Description"
            value={description}
            onChange={setDescription}
            placeholder="Enter description..."
            disabled={saving}
          />
        </FormStack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button variant="primary" type="submit" onClick={save} disabled={saving}>
          {saving ? 'Saving...' : 'Save'}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
