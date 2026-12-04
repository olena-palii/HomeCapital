import { Fragment, useState } from 'react';
import { countOf } from '../../format/formatters';
import { Button, Checkbox, Dialog, DialogBody, DialogFooter, FieldLabelHidden, FormStack, MessageBox } from '../base';
import { noPageContext } from './form';
import type { BulkField, FormFields, PageContext, SaveErrors } from './form';
import { topMessage, useSave } from './useSave';

export type BulkUpdateDialogProps<TValues, TChoices = object> = {
  /** Number of selected records, for "Update N selected record(s)". */
  count: number;
  fields: FormFields<TValues, TChoices>;
  /** What the fields see besides their values; nothing loaded and no scope when not given. */
  page?: PageContext<TChoices>;
  /** The fields to offer, in this order. */
  bulk: BulkField<TValues, TChoices>[];
  /** The values every selected record has, as the form holds them: a field with one starts with it. */
  common?: Partial<TValues>;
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
  common,
  onSave,
  onClose,
}: BulkUpdateDialogProps<TValues, TChoices>) {
  const offered = bulk.map(({ field }) => fields.find((candidate) => candidate.id === field)!);
  const [ticked, setTicked] = useState<string[]>([]);
  // What every field starts with: the default values, then the bulk values where a page gives them, then the values
  // the selected records share.
  const [starts] = useState(
    () =>
      ({
        ...Object.fromEntries(fields.map((field) => [field.id, field.defaultValue])),
        ...Object.fromEntries(
          bulk.flatMap(({ field, value }) => (value === undefined ? [] : [[field, startValue(value, page.choices)]])),
        ),
        ...common,
      }) as TValues,
  );
  // The value of every field, ticked or not, so unticking and ticking again keeps what was entered.
  const [values, setValues] = useState(starts);
  // What a field sees of the other fields: the entered value of a ticked one, the start of an unticked one, as an
  // unticked field leaves the records as they are.
  const seen = Object.fromEntries(
    fields.map((field) => [field.id, (ticked.includes(field.id) ? values : starts)[field.id]]),
  ) as TValues;
  const seenBy = (field: (typeof offered)[number]) => ({ ...seen, [field.id]: values[field.id] });
  // A field that shows nothing, such as the type of accounts that are all of Cash, is not offered and not saved.
  const ignore = () => undefined;
  const shown = offered.filter((field) => {
    const control = field.render(
      {
        value: values[field.id],
        values: seenBy(field),
        onChange: ignore,
        setValues: ignore,
        disabled: true,
        mode: 'bulk',
      },
      page,
    );
    return control !== null && control !== undefined && control !== false;
  });
  const sent = ticked.filter((id) => shown.some((field) => field.id === id));
  const { saving, fieldErrors, message, save, clearError } = useSave(() =>
    onSave(Object.fromEntries(sent.map((id) => [id, values[id as keyof TValues]])) as Partial<TValues>),
  );
  /** The control of a shown field. */
  const controlOf = (field: (typeof offered)[number]) =>
    field.render(
      {
        value: values[field.id],
        values: seenBy(field),
        onChange: (value) => {
          setValues({ ...values, [field.id]: value });
          clearError(field.id);
        },
        // Every field is set on its own here: only the field's own value of the patch applies. The errors of every
        // field of the patch are cleared.
        setValues: (patch) => {
          if (!(field.id in patch)) return;
          setValues({ ...values, [field.id]: patch[field.id] });
          for (const id of Object.keys(patch)) clearError(id);
        },
        error: fieldErrors[field.id],
        disabled: saving,
        mode: 'bulk',
      },
      page,
    );
  // A field that is not ticked shows no control: its error is said at the top.
  const said = topMessage(
    message,
    fieldErrors,
    sent.map((id) => String(id)),
  );
  const tick = (id: string, on: boolean) => setTicked(on ? [...ticked, id] : ticked.filter((other) => other !== id));
  return (
    <Dialog title="Bulk Update" onClose={onClose} busy={saving}>
      <DialogBody>
        <FormStack>
          {said && <MessageBox kind="error">{said}</MessageBox>}
          <div className="flex flex-col gap-1">
            <p className="font-body text-text">
              Update <strong>{countOf(count, 'selected record')}</strong>
            </p>
            <p className="font-body text-text-muted">Select the fields you want to update and provide new values.</p>
          </div>
          {shown.map((field) => (
            <Fragment key={field.id}>
              {/* Named apart from the field's own control under it, which keeps that label as its accessible name. */}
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
                  <FieldLabelHidden value>{controlOf(field)}</FieldLabelHidden>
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
        <Button variant="accent" type="submit" onClick={() => void save()} disabled={saving || sent.length === 0}>
          {saving ? 'Saving...' : 'Update'}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
