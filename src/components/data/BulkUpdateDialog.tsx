import { Fragment, useState } from 'react';
import { countOf } from '../../format/formatters';
import { Button, Checkbox, Dialog, DialogBody, DialogFooter, FormStack, MessageBox } from '../base';
import type { BulkField, FormFields, SaveErrors } from './form';
import { useSave } from './useSave';

export type BulkUpdateDialogProps<TValues> = {
  /** Number of selected records, for "Update N selected record(s)". */
  count: number;
  fields: FormFields<TValues>;
  /** The fields to offer, in this order. */
  bulk: BulkField<TValues>[];
  /** Only the ticked fields, with the values in their inputs; resolves to `null` when saved. */
  onSave: (patch: Partial<TValues>) => Promise<SaveErrors | null>;
  onClose: () => void;
};

/** Bulk Update dialog of [user-interface.md 4.3](../../../docs/design/user-interface.md#43-bulk-update). */
export function BulkUpdateDialog<TValues>({ count, fields, bulk, onSave, onClose }: BulkUpdateDialogProps<TValues>) {
  const offered = bulk.map(({ field }) => fields.find((candidate) => candidate.id === field)!);
  const [ticked, setTicked] = useState<string[]>([]);
  // The value of every field, ticked or not, so unticking and ticking again keeps what was entered: the default
  // values, then the bulk values where a page gives them.
  const [values, setValues] = useState(
    () =>
      ({
        ...Object.fromEntries(fields.map((field) => [field.id, field.defaultValue])),
        ...Object.fromEntries(bulk.flatMap(({ field, value }) => (value === undefined ? [] : [[field, value]]))),
      }) as TValues,
  );
  const { saving, fieldErrors, message, save, clearError } = useSave(() =>
    onSave(Object.fromEntries(ticked.map((id) => [id, values[id as keyof TValues]])) as Partial<TValues>),
  );
  const tick = (id: string, on: boolean) => setTicked(on ? [...ticked, id] : ticked.filter((other) => other !== id));
  return (
    <Dialog title="Bulk Update" onClose={onClose} busy={saving}>
      <DialogBody>
        <FormStack>
          {message && <MessageBox kind="error">{message}</MessageBox>}
          <div className="flex flex-col gap-1">
            <p className="font-body text-text">
              Update <strong>{countOf(count, 'selected record')}</strong>
            </p>
            <p className="font-body text-text-muted">Select the fields you want to update and provide new values.</p>
          </div>
          {offered.map((field) => (
            <Fragment key={field.id}>
              <Checkbox
                label={field.label}
                checked={ticked.includes(field.id)}
                onChange={(on) => tick(field.id, on)}
                disabled={saving}
              />
              {/* Under the name of its field (a 16px box and an 8px gap in), so it reads as that field's value. */}
              {ticked.includes(field.id) && (
                <div className="pl-6">
                  {field.render({
                    value: values[field.id],
                    onChange: (value) => {
                      setValues({ ...values, [field.id]: value });
                      clearError(field.id);
                    },
                    error: fieldErrors[field.id],
                    disabled: saving,
                  })}
                </div>
              )}
            </Fragment>
          ))}
        </FormStack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button variant="accent" type="submit" onClick={() => void save()} disabled={saving || ticked.length === 0}>
          {saving ? 'Saving...' : 'Update'}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
