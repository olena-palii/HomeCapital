import { Fragment, useState } from 'react';
import { countOf } from '../../format/formatters';
import { Button, Checkbox, Dialog, DialogBody, DialogFooter, FieldLabelHidden, FormStack, MessageBox } from '../base';
import { noPageContext, rendersNothing } from './form';
import type { BulkField, FormFields, PageContext, SaveErrors } from './form';
import { topMessage, useSave } from './useSave';

export type BulkUpdateDialogProps<TValues, TChoices = object> = {
  count: number;
  fields: FormFields<TValues, TChoices>;
  page?: PageContext<TChoices>;
  bulk: BulkField<TValues, TChoices>[];
  common?: Partial<TValues>;
  onSave: (patch: Partial<TValues>) => Promise<SaveErrors | null>;
  onClose: () => void;
};

function startValue<TValues, TChoices>(
  value: BulkField<TValues, TChoices>['value'],
  choices: Partial<TChoices>,
): unknown {
  return typeof value === 'function' ? (value as (choices: Partial<TChoices>) => unknown)(choices) : value;
}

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
  const [values, setValues] = useState(starts);
  const valuesAfterUpdate = Object.fromEntries(
    fields.map((field) => [field.id, (ticked.includes(field.id) ? values : starts)[field.id]]),
  ) as TValues;
  const seenBy = (field: (typeof offered)[number]) => ({ ...valuesAfterUpdate, [field.id]: values[field.id] });
  const ignoredWhileCheckingShown = () => undefined;
  const shown = offered.filter((field) => {
    const control = field.render(
      {
        value: values[field.id],
        values: seenBy(field),
        onChange: ignoredWhileCheckingShown,
        setValues: ignoredWhileCheckingShown,
        disabled: true,
        mode: 'bulk',
      },
      page,
    );
    return !rendersNothing(control);
  });
  const sent = ticked.filter((id) => shown.some((field) => field.id === id));
  const { saving, fieldErrors, message, save, clearError } = useSave(() =>
    onSave(Object.fromEntries(sent.map((id) => [id, values[id as keyof TValues]])) as Partial<TValues>),
  );
  const controlOf = (field: (typeof offered)[number]) =>
    field.render(
      {
        value: values[field.id],
        values: seenBy(field),
        onChange: (value) => {
          setValues({ ...values, [field.id]: value });
          clearError(field.id);
        },
        setValues: (patch) => {
          const patchSetsThisField = field.id in patch;
          if (!patchSetsThisField) return;
          setValues({ ...values, [field.id]: patch[field.id] });
          for (const id of Object.keys(patch)) clearError(id);
        },
        error: fieldErrors[field.id],
        disabled: saving,
        mode: 'bulk',
      },
      page,
    );
  const idsWithControl = sent.map((id) => String(id));
  const said = topMessage(message, fieldErrors, idsWithControl);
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
              <Checkbox
                label={field.label}
                aria-label={`Update ${field.label}`}
                checked={ticked.includes(field.id)}
                onChange={(on) => tick(field.id, on)}
                disabled={saving}
              />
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
