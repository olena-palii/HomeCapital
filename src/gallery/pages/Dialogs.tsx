import { useState } from 'react';
import { CircleCheckBig, DatabaseZap, FlaskConical, Trash2, TriangleAlert } from 'lucide-react';
import {
  AlertDialog,
  AmountInput,
  Button,
  Checkbox,
  ColorField,
  DateField,
  Dialog,
  DialogBody,
  DialogFooter,
  FormRow,
  FormStack,
  Select,
  TextArea,
  TextInput,
} from '../../components/base';
import type { AlertTone } from '../../components/base';
import {
  BulkUpdateDialog,
  CannotDeleteDialog,
  ConfirmDeleteDialog,
  FeeChooser,
  LockedFieldsNotice,
  RecordChooser,
  RecordDialog,
  ResyncDialog,
  VersionsDialog,
} from '../../components/data';
import type { FormFields, SaveErrors } from '../../components/data';
import { TransferDialog } from '../../pages/transfers/TransferDialog';
import type { TransferValues } from '../../pages/transfers/transfers';
import type { AccountChoice } from '@services';
import { Section } from '../chrome';

type BaseDialogExample = 'form' | 'long' | 'wide alert' | AlertTone;

const alertTones: AlertTone[] = ['danger', 'warning', 'success', 'neutral'];

const ok = (close: () => void) => (
  <Button variant="primary" onClick={close}>
    OK
  </Button>
);

export function DialogsPage() {
  const [open, setOpen] = useState<BaseDialogExample | null>(null);
  const close = () => setOpen(null);

  return (
    <Section title="Dialogs">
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
      <Button variant="secondary" size="wide" onClick={() => setOpen('wide alert')}>
        Alert: wide
      </Button>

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
      {open === 'wide alert' && (
        <AlertDialog
          tone="neutral"
          icon={FlaskConical}
          title="Welcome"
          size="wide"
          onClose={close}
          actions={
            <>
              <Button variant="primary" size="fit" onClick={close}>
                Open Demo
              </Button>
              <Button variant="secondary" size="fit" onClick={close}>
                Start with My Data
              </Button>
            </>
          }
        >
          <p>Look around with demo data, or start with your own.</p>
          <p>You can open or remove the demo later from the File menu.</p>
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
    </Section>
  );
}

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

type CategoryValues = {
  color: string;
  name: string;
  type: 'expenses' | 'taxes' | 'commissions';
  mandatory: boolean;
  regular: boolean;
};

const typeOptions = [
  { value: 'expenses' as const, label: 'Expenses' },
  { value: 'taxes' as const, label: 'Taxes' },
  { value: 'commissions' as const, label: 'Commissions' },
];

const categoryFields: FormFields<CategoryValues> = [
  {
    id: 'color',
    label: 'Color',
    defaultValue: '#2563eb',
    render: ({ value, onChange, disabled }) => (
      <ColorField label="Color" value={value} onChange={onChange} disabled={disabled} />
    ),
  },
  {
    id: 'name',
    label: 'Name',
    defaultValue: '',
    render: (control) => <TextInput label="Name" required placeholder="Enter category name" {...control} />,
  },
  {
    id: 'type',
    label: 'Type',
    defaultValue: 'expenses',
    render: (control) => <Select label="Type" options={typeOptions} {...control} />,
  },
  {
    id: 'mandatory',
    label: 'Mandatory',
    defaultValue: false,
    row: 'flags',
    render: ({ value, onChange, disabled }) => (
      <Checkbox label="Mandatory" checked={value} onChange={onChange} disabled={disabled} />
    ),
  },
  {
    id: 'regular',
    label: 'Regular',
    defaultValue: false,
    row: 'flags',
    render: ({ value, onChange, disabled }) => (
      <Checkbox label="Regular" checked={value} onChange={onChange} disabled={disabled} />
    ),
  },
];

const categoryDefaults: CategoryValues = {
  color: '#2563eb',
  name: '',
  type: 'expenses',
  mandatory: false,
  regular: false,
};

const later = <T,>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), 1000));

const failed: SaveErrors = { fields: { name: 'Name is required' }, message: 'Duplicate entry' };

const keptNames = Array.from({ length: 30 }, (_, index) => `Category ${index + 1}`);

type RecordExample =
  | 'record'
  | 'bulk'
  | 'confirm'
  | 'confirmFees'
  | 'confirmRow'
  | 'resync'
  | 'versions'
  | 'versionsEmpty'
  | 'kept'
  | 'notUpdated'
  | 'transfer'
  | 'transferSent'
  | 'recordLocked'
  | 'transferLocked'
  | 'feeChooser'
  | 'recordChooser';

const galleryVersions = [
  { id: 6, created_at: 1_773_580_500, source: 'mcp' as const, items: 24, size: 21_504, current: true },
  { id: 5, created_at: 1_773_580_500, source: 'edits' as const, items: 23, size: 20_480, current: false },
  { id: 4, created_at: 1_773_500_000, source: 'restore' as const, items: 21, size: 19_456, current: false },
  { id: 3, created_at: 1_773_450_000, source: 'saved' as const, items: 22, size: 19_968, current: false },
  { id: 2, created_at: 1_773_400_000, source: 'import' as const, items: 21, size: 19_456, current: false },
  { id: 1, created_at: 1_773_400_000, source: 'edits' as const, items: 9, size: 8_192, current: false },
];

const recordTabs = [
  { value: 'incomes', label: 'Incomes' },
  { value: 'transfers', label: 'Transfers' },
  { value: 'investments', label: 'Investments' },
  { value: 'dividends', label: 'Dividends' },
] as const;

const transferAccount = (id: number, name: string, fields: Partial<AccountChoice> = {}): AccountChoice => ({
  id,
  institution_id: 1,
  institution_name: 'Monobank',
  institution_kind: 'bank',
  name,
  label: `Monobank - ${name}`,
  currency: null,
  account_number: null,
  iban: null,
  status: 'active',
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
  ...fields,
});

const transferAccounts = [
  transferAccount(4, 'Wallet', { institution_id: 0, institution_name: 'Cash', institution_kind: 'cash' }),
  transferAccount(1, 'Black', { account_number: '4711221234/2010' }),
  transferAccount(2, 'White'),
  transferAccount(3, 'Koruna', { currency: 'CZK' }),
  transferAccount(5, 'Euro', { institution_id: 2, institution_name: 'Binance', institution_kind: 'exchange' }),
];

const transferCurrencies = [
  { code: 'EUR', name: 'Euro' },
  { code: 'USD', name: 'US Dollar' },
  { code: 'CZK', name: 'Czech Koruna' },
];

const transferTypes = [
  { value: 'transfer', label: 'Transfer' },
  { value: 'atm', label: 'ATM' },
  { value: 'fx', label: 'FX' },
] as const;

const newTransfer: TransferValues = {
  type: 'transfer',
  from_account_id: '',
  sent_amount: '',
  sent_currency: 'EUR',
  sent_date: '2026-11-26',
  sent_description: '',
  to_account_id: '',
  received_amount: '',
  received_currency: 'EUR',
  received_date: '2026-11-26',
  received_description: '',
};
const sentTransfer: TransferValues = {
  ...newTransfer,
  from_account_id: '1',
  sent_amount: '1500',
  sent_description: 'Wire sent',
  received_currency: '',
  received_date: '',
};

const transferFailed: SaveErrors = {
  fields: { sent_amount: 'Sent amount is required' },
  message: 'An ATM transfer cannot have two bank accounts',
};

export function RecordDialogsPage() {
  const [open, setOpen] = useState<RecordExample | null>(null);
  const close = () => setOpen(null);

  return (
    <Section title="Record dialogs">
      <Button variant="secondary" onClick={() => setOpen('record')}>
        Add / Edit
      </Button>
      <Button variant="secondary" onClick={() => setOpen('bulk')}>
        Bulk Update
      </Button>
      <Button variant="secondary" onClick={() => setOpen('confirm')}>
        Confirm Deletion
      </Button>
      <Button variant="secondary" onClick={() => setOpen('confirmRow')}>
        Confirm Deletion of a row
      </Button>
      <Button variant="secondary" onClick={() => setOpen('kept')}>
        Cannot Delete
      </Button>
      <Button variant="secondary" onClick={() => setOpen('resync')}>
        Resync
      </Button>
      <Button variant="secondary" onClick={() => setOpen('versions')}>
        Versions
      </Button>
      <Button variant="secondary" onClick={() => setOpen('versionsEmpty')}>
        Versions, none yet
      </Button>
      <Button variant="secondary" onClick={() => setOpen('notUpdated')}>
        Cannot Update
      </Button>
      <Button variant="secondary" onClick={() => setOpen('transfer')}>
        Add Transfer
      </Button>
      <Button variant="secondary" onClick={() => setOpen('transferSent')}>
        Edit Transfer, sent only
      </Button>
      <Button variant="secondary" onClick={() => setOpen('recordLocked')}>
        Add Category, with a notice
      </Button>
      <Button variant="secondary" onClick={() => setOpen('transferLocked')}>
        Edit Transfer, sent side made of a transaction
      </Button>
      <Button variant="secondary" onClick={() => setOpen('confirmFees')}>
        Confirm Deletion of records with fees
      </Button>
      <Button variant="secondary" onClick={() => setOpen('feeChooser')}>
        Add Commission
      </Button>
      <Button variant="secondary" onClick={() => setOpen('recordChooser')}>
        Link Transaction
      </Button>

      {open === 'record' && (
        <RecordDialog
          title="Add Category"
          fields={categoryFields}
          initial={categoryDefaults}
          onSave={() => later(failed)}
          onClose={close}
        />
      )}
      {open === 'recordLocked' && (
        <RecordDialog
          title="Add Category"
          fields={categoryFields}
          initial={categoryDefaults}
          notice={<LockedFieldsNotice message="Account, Date, and Currency follow the transaction." />}
          onSave={() => later(failed)}
          onClose={close}
        />
      )}
      {open === 'transferLocked' && (
        <TransferDialog
          mode="edit"
          initial={sentTransfer}
          accounts={transferAccounts}
          currencies={transferCurrencies}
          typeOptions={transferTypes}
          locked={['from_account_id', 'sent_date', 'sent_currency']}
          notice={<LockedFieldsNotice message="Account, Date, and Currency follow the linked transaction." />}
          onSave={() => later(null).then(() => (close(), null))}
          onClose={close}
        />
      )}
      {open === 'bulk' && (
        <BulkUpdateDialog
          count={3}
          fields={categoryFields}
          bulk={[{ field: 'color' }, { field: 'type' }, { field: 'mandatory' }]}
          onSave={async () => {
            await later(null);
            close();
            return null;
          }}
          onClose={close}
        />
      )}
      {open === 'confirm' && (
        <ConfirmDeleteDialog count={2} onDelete={() => later('Could not delete the records')} onClose={close} />
      )}
      {open === 'confirmFees' && (
        <ConfirmDeleteDialog
          count={2}
          note="2 commissions and 1 tax charged on them will stay, linked to nothing."
          onDelete={() => later('Could not delete the records')}
          onClose={close}
        />
      )}
      {open === 'feeChooser' && (
        <FeeChooser
          title="Add Commission"
          hint="Commissions linked to nothing, on the date and in the currency of the transfer. Search finds later commissions in the same currency."
          emptyText="No matching commissions"
          choices={[
            { id: 1, date: '2026-03-30', amount: 5, currency: 'EUR', type: 'Banking', description: 'SWIFT fee' },
            { id: 2, date: '2026-03-30', amount: 120, currency: 'EUR', type: 'Unknown', description: null },
          ]}
          onSearch={() => undefined}
          onAdd={() => later('Could not add the commissions')}
          onClose={close}
        />
      )}
      {open === 'recordChooser' && (
        <RecordChooser
          title="Link Transaction"
          fee={{
            id: 1,
            date: '2026-03-30',
            amount: 5,
            currency: 'EUR',
            type: 'Banking',
            description: 'SWIFT fee',
            caption: 'This commission',
          }}
          tables={recordTabs}
          table="transfers"
          onTable={() => undefined}
          choices={[
            {
              id: 1,
              label: 'Monobank Black -> Wise USD',
              parts: [
                { date: '2026-03-30', amount: 1000, currency: 'EUR' },
                { date: '2026-04-02', amount: 1080, currency: 'USD' },
              ],
            },
            { id: 2, label: 'Monobank Black', parts: [{ date: '2026-03-30', amount: 200, currency: 'EUR' }] },
          ]}
          onSearch={() => undefined}
          onChoose={close}
          onClose={close}
        />
      )}
      {open === 'confirmRow' && (
        <ConfirmDeleteDialog
          count={1}
          name="Groceries"
          onDelete={() => later('Could not delete the record')}
          onClose={close}
        />
      )}
      {open === 'resync' && (
        <ResyncDialog title="Resync Prices" onResync={() => later('No network connection')} onClose={close}>
          <p>
            All stored prices of <strong>ICOM</strong> for all years will be deleted, including entered and imported
            ones, and downloaded again from Yahoo Finance. This action cannot be undone.
          </p>
        </ResyncDialog>
      )}
      {(open === 'versions' || open === 'versionsEmpty') && (
        <VersionsDialog
          noun="rule"
          versions={open === 'versions' ? galleryVersions : []}
          totalSize={open === 'versions' ? 61_440 : 0}
          onRestore={() => later('Category "Pets" is not found')}
          onDownload={() => undefined}
          onDelete={() => later(null)}
          onSave={() => later(null)}
          onClose={close}
        />
      )}
      {open === 'notUpdated' && (
        <AlertDialog tone="warning" icon={TriangleAlert} title="Cannot Update" onClose={close} actions={ok(close)}>
          <p>
            <strong>Cannot update 2 transfers</strong>: the change breaks a rule of a transfer, or the transfer has no
            such side.
          </p>
        </AlertDialog>
      )}
      {(open === 'transfer' || open === 'transferSent') && (
        <TransferDialog
          mode={open === 'transfer' ? 'add' : 'edit'}
          initial={open === 'transfer' ? newTransfer : sentTransfer}
          accounts={transferAccounts}
          currencies={transferCurrencies}
          typeOptions={transferTypes}
          onSave={(values) =>
            later(values.sent_amount === '' ? transferFailed : null).then((errors) => {
              if (!errors) close();
              return errors;
            })
          }
          onClose={close}
        />
      )}
      {open === 'kept' && (
        <CannotDeleteDialog
          recordName="category"
          names={keptNames}
          reasons={[
            'Categories with related expenses cannot be deleted.\nPlease delete or reassign the expenses first.',
          ]}
          onClose={close}
        />
      )}
    </Section>
  );
}
