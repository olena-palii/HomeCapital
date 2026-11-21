import { useState } from 'react';
import { Button, Checkbox, ColorField, Select, TextInput } from '../components/base';
import { BulkUpdateDialog, CannotDeleteDialog, ConfirmDeleteDialog, RecordDialog } from '../components/data';
import type { FormFields, SaveErrors } from '../components/data';

type Values = {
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

const fields: FormFields<Values> = [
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
  // Two fields of one row.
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

const defaults: Values = { color: '#2563eb', name: '', type: 'expenses', mandatory: false, regular: false };

/** Resolves after a second, so the saving state stays in view. */
const later = <T,>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), 1000));

const failed: SaveErrors = { fields: { name: 'Name is required' }, message: 'Duplicate entry' };

const keptNames = Array.from({ length: 30 }, (_, index) => `Category ${index + 1}`);

type Example = 'record' | 'bulk' | 'confirm' | 'kept';

/** Buttons that open each record dialog with Categories fields; saving takes a second, then shows errors or closes. */
export function RecordDialogExamples() {
  const [open, setOpen] = useState<Example | null>(null);
  const close = () => setOpen(null);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen('record')}>
        Add / Edit
      </Button>
      <Button variant="secondary" onClick={() => setOpen('bulk')}>
        Bulk Update
      </Button>
      <Button variant="secondary" onClick={() => setOpen('confirm')}>
        Confirm Deletion
      </Button>
      <Button variant="secondary" onClick={() => setOpen('kept')}>
        Cannot Delete
      </Button>

      {open === 'record' && (
        <RecordDialog
          title="Add Category"
          fields={fields}
          initial={defaults}
          onSave={() => later(failed)}
          onClose={close}
        />
      )}
      {open === 'bulk' && (
        <BulkUpdateDialog
          count={3}
          fields={fields}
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
    </>
  );
}
