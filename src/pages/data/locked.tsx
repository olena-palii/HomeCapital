import type { ReactNode } from 'react';
import { LockedFieldsNotice } from '../../components/data';
import type { FieldControl, FormFields, PageContext } from '../../components/data';

export const newLockedNotice = 'Account, Date, and Currency follow the transaction.';

export const editLockedNotice = 'Account, Date, and Currency follow the linked transaction.';

export const lockedRecordFields = ['account_id', 'date', 'original_currency'];

export function tradeLocked(institution: string, name: string) {
  return {
    fields: ['date', 'original_currency', institution, 'operation'],
    added: `Date, Currency, ${name}, and Operation follow the transaction.`,
    edited: `Date, Currency, ${name}, and Operation follow the linked transaction.`,
  };
}

export function lockFields<TValues, TChoices>(
  fields: FormFields<TValues, TChoices>,
  locked: readonly string[],
): FormFields<TValues, TChoices> {
  if (locked.length === 0) return fields;
  type Render = (control: FieldControl<unknown, TValues>, page: PageContext<TChoices>) => ReactNode;
  return fields.map((field) => {
    const render = field.render as unknown as Render;
    const withoutSettingLocked = (control: FieldControl<unknown, TValues>): FieldControl<unknown, TValues> => ({
      ...control,
      setValues: (patch) =>
        control.setValues(
          Object.fromEntries(Object.entries(patch).filter(([key]) => !locked.includes(key))) as Partial<TValues>,
        ),
    });
    const own = locked.includes(field.id);
    return {
      ...field,
      render: ((control, page) =>
        render({ ...withoutSettingLocked(control), ...(own && { disabled: true }) }, page)) as Render,
    };
  });
}

export function lockedNotice(message: string): ReactNode {
  return <LockedFieldsNotice message={message} />;
}
