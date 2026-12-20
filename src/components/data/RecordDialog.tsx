import { Fragment, useState } from 'react';
import type { ReactNode } from 'react';
import { Button, Dialog, DialogBody, DialogFooter, FormRow, FormStack, MessageBox } from '../base';
import { noPageContext, rendersNothing } from './form';
import type { FormFields, PageContext, SaveErrors } from './form';
import { topMessage, useSave } from './useSave';

export type RecordDialogProps<TValues, TChoices = object> = {
  title: string;
  mode?: 'add' | 'edit';
  fields: FormFields<TValues, TChoices>;
  page?: PageContext<TChoices>;
  initial: TValues;
  onSave: (values: TValues) => Promise<SaveErrors | null>;
  onClose: () => void;
  notice?: ReactNode;
  saveLabel?: string;
};

function rowsOf<TFields extends { row?: string }[]>(fields: TFields): TFields[number][][] {
  const rows: TFields[number][][] = [];
  for (const field of fields) {
    const last = rows[rows.length - 1];
    if (field.row !== undefined && last?.[0].row === field.row) last.push(field);
    else rows.push([field]);
  }
  return rows;
}

function partErrors(fieldErrors: SaveErrors['fields'], id: string): Partial<Record<string, string>> {
  const prefix = `${id}.`;
  return Object.fromEntries(
    Object.entries(fieldErrors).flatMap(([key, error]) =>
      error && key.startsWith(prefix) ? [[key.slice(prefix.length), error]] : [],
    ),
  );
}

export function RecordDialog<TValues, TChoices = object>({
  title,
  mode = 'add',
  fields,
  page = noPageContext<TChoices>(),
  initial,
  onSave,
  onClose,
  notice,
  saveLabel = 'Save',
}: RecordDialogProps<TValues, TChoices>) {
  const [values, setValues] = useState(initial);
  const { saving, fieldErrors, message, save, clearError } = useSave(() => onSave(values));
  const idsWithControl: string[] = [];
  const rows = rowsOf(fields).map((row) => {
    const shown = row
      .map((field) => ({
        field,
        control: field.render(
          {
            value: values[field.id],
            values,
            onChange: (value) => {
              setValues({ ...values, [field.id]: value });
              clearError(field.id);
            },
            setValues: (patch) => {
              setValues({ ...values, ...patch });
              for (const id of Object.keys(patch)) clearError(id);
            },
            error: fieldErrors[field.id],
            errors: partErrors(fieldErrors, field.id),
            disabled: saving,
            mode,
          },
          page,
        ),
      }))
      .filter(({ control }) => !rendersNothing(control));
    for (const { field } of shown)
      idsWithControl.push(
        field.id,
        ...Object.keys(partErrors(fieldErrors, field.id)).map((part) => `${field.id}.${part}`),
      );
    const controls = shown.map(({ field, control }) => <Fragment key={field.id}>{control}</Fragment>);
    if (row.length === 1) return controls;
    const someFieldAsksForWidth = row.some((field) => field.track);
    const tracks = someFieldAsksForWidth ? shown.map(({ field }) => field.track ?? 'minmax(0, 1fr)') : undefined;
    return (
      <FormRow key={row[0].id} tracks={tracks}>
        {controls}
      </FormRow>
    );
  });
  const said = topMessage(message, fieldErrors, idsWithControl);
  return (
    <Dialog title={title} onClose={onClose} busy={saving}>
      <DialogBody>
        <FormStack>
          {notice}
          {said && <MessageBox kind="error">{said}</MessageBox>}
          {rows}
        </FormStack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button variant="primary" type="submit" onClick={() => void save()} disabled={saving}>
          {saving ? 'Saving...' : saveLabel}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
