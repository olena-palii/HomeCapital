import { Fragment, useState } from 'react';
import { countOf } from '../../format/formatters';
import { Button, Checkbox, Dialog, DialogBody, DialogFooter, FormStack, MessageBox } from '../base';
import { noPageContext } from './form';
import type { BulkField, FormFields, PageContext, SaveErrors } from './form';
import { useSave } from './useSave';

export type BulkUpdateDialogProps<TValues, TChoices = object> = {
  /** Number of selected records, for "Update N selected record(s)". */
  count: number;
  fields: FormFields<TValues, TChoices>;
  /** What the fields see besides their values; nothing loaded and no scope when not given. */
  page?: PageContext<TChoices>;
  /** The fields to offer, in this order. */
  bulk: BulkField<TValues, TChoices>[];
  /** Only the ticked fields, with the values in their inputs; resolves to `null` when saved. */
  onSave: (patch: Partial<TValues>) => Promise<SaveErrors | null>;
  onClose: () => void;
};

/** The value a bulk field's input starts with: as given, or worked out from the choices. */
function startValue<TValues, TChoices>(
  value: BulkField<TValues, TChoices>['value'],
  choices: Partial<TChoices>,
): unknown {
  return typeof value === 'function' ? (value as (choices: Partial<TChoices>) => unknown)(choices) : value;
}

/** Bulk Update dialog of [user-interface.md 4.3](../../../docs/design/user-interface.md#43-bulk-update). */
export function BulkUpdateDialog<TValues, TChoices = object>({
  count,
  fields,
  page = noPageContext<TChoices>(),
  bulk,
  onSave,
  onClose,
}: BulkUpdateDialogProps<TValues, TChoices>) {
  const offered = bulk.map(({ field }) => fields.find((candidate) => candidate.id === field)!);
  const [ticked, setTicked] = useState<string[]>([]);
  // The value of every field, ticked or not, so unticking and ticking again keeps what was entered: the default
  // values, then the bulk values where a page gives them.
  const [values, setValues] = useState(
    () =>
      ({
        ...Object.fromEntries(fields.map((field) => [field.id, field.defaultValue])),
        ...Object.fromEntries(
          bulk.flatMap(({ field, value }) => (value === undefined ? [] : [[field, startValue(value, page.choices)]])),
        ),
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
              {/* Named apart from the field's own control under it, which has the same visible label. */}
              <Checkbox
                label={field.label}
                aria-label={`Update ${field.label}`}
                checked={ticked.includes(field.id)}
                onChange={(on) => tick(field.id, on)}
                disabled={saving}
              />
              {/*
                Under the name of its field (a 16px box and an 8px gap in), so it reads as that field's value. A flex
                column, so an inline control such as a checkbox sits on no line box and its check mark moves nothing.
              */}
              {ticked.includes(field.id) && (
                <div className="flex flex-col pl-6">
                  {field.render(
                    {
                      value: values[field.id],
                      values,
                      onChange: (value) => {
                        setValues({ ...values, [field.id]: value });
                        clearError(field.id);
                      },
                      // Every field is set on its own here: only the field's own value of the patch applies.
                      setValues: (patch) => {
                        if (!(field.id in patch)) return;
                        setValues({ ...values, [field.id]: patch[field.id] });
                        clearError(field.id);
                      },
                      error: fieldErrors[field.id],
                      disabled: saving,
                    },
                    page,
                  )}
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
