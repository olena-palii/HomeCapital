import { useState } from 'react';
import { CircleCheckBig, DatabaseZap, Trash2, TriangleAlert } from 'lucide-react';
import {
  AlertDialog,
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
import type { AlertTone } from '../components/base';

type Example = 'form' | 'long' | AlertTone;

const alertTones: AlertTone[] = ['danger', 'warning', 'success', 'neutral'];

/** OK that closes an alert. */
const ok = (close: () => void) => (
  <Button variant="primary" onClick={close}>
    OK
  </Button>
);

/** Buttons that open one example of each kind of dialog, and an alert of each tone. */
export function DialogExamples() {
  const [open, setOpen] = useState<Example | null>(null);
  const close = () => setOpen(null);

  return (
    <>
      <Button variant="secondary" size="wide" onClick={() => setOpen('form')}>
        Form dialog
      </Button>
      <Button variant="secondary" size="wide" onClick={() => setOpen('long')}>
        Long dialog
      </Button>
      {alertTones.map((tone) => (
        <Button key={tone} variant="secondary" size="wide" onClick={() => setOpen(tone)}>
          {`Alert: ${tone}`}
        </Button>
      ))}

      {open === 'form' && <FormExample onClose={close} />}
      {open === 'danger' && (
        <AlertDialog
          tone="danger"
          icon={Trash2}
          title="Confirm Deletion"
          onClose={close}
          actions={
            <>
              <Button variant="secondary" onClick={close}>
                Cancel
              </Button>
              <Button variant="danger" onClick={close}>
                Delete
              </Button>
            </>
          }
        >
          <p>
            Are you sure you want to delete <strong>2 selected records</strong>? This action cannot be undone.
          </p>
        </AlertDialog>
      )}
      {open === 'warning' && (
        <AlertDialog tone="warning" icon={TriangleAlert} title="Cannot Delete" onClose={close} actions={ok(close)}>
          <p>
            <strong>Cannot delete 2 categories:</strong> Food, Rent.
          </p>
          <p>Categories with related expenses cannot be deleted. Please delete or reassign the expenses first.</p>
        </AlertDialog>
      )}
      {open === 'success' && (
        <AlertDialog
          tone="success"
          icon={CircleCheckBig}
          title="Rates are up to date"
          onClose={close}
          actions={ok(close)}
        >
          <p>Exchange rates of every default currency were downloaded.</p>
        </AlertDialog>
      )}
      {open === 'neutral' && (
        <AlertDialog
          tone="neutral"
          icon={DatabaseZap}
          title="Could not load the app data"
          onClose={close}
          actions={
            <>
              <Button variant="secondary" onClick={close}>
                Quit
              </Button>
              <Button variant="primary" onClick={close}>
                Try again
              </Button>
            </>
          }
        >
          <p>The database could not be opened.</p>
          <p className="text-text-muted">SQLITE_CANTOPEN: unable to open database file</p>
        </AlertDialog>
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
