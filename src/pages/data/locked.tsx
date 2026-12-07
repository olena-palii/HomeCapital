import type { ReactNode } from 'react';
import { LockedFieldsNotice } from '../../components/data';
import type { FieldControl, FormFields, PageContext } from '../../components/data';

/** What the dialog of a new record made of a transaction says of the values it takes from it. */
export const newLockedNotice = 'Account, Date, and Currency follow the transaction.';

/** What Edit of a record made of a transaction says of the values it takes from it. */
export const editLockedNotice = 'Account, Date, and Currency follow the linked transaction.';

/** The values of a record made of a transaction that are those of the transaction, as the dialog fields name them. */
export const lockedRecordFields = ['account_id', 'date', 'original_currency'];

/**
 * What a trade made of a transaction takes from it, as the dialog fields name them, and what its dialogs say of it.
 * @param institution - the field of the broker or the exchange.
 * @param name - how the dialog names it: Broker or Exchange.
 */
export function tradeLocked(institution: string, name: string) {
  return {
    fields: ['date', 'original_currency', institution, 'operation'],
    added: `Date, Currency, ${name}, and Operation follow the transaction.`,
    edited: `Date, Currency, ${name}, and Operation follow the linked transaction.`,
  };
}

/**
 * The fields of a dialog with some of them disabled: the values a record takes from its transaction. No field sets
 * them either, as a stock sets the currency of its trade.
 * @param fields - the fields of the dialog.
 * @param locked - the ids of the fields that are not changed.
 * @returns the fields; the same list without any locked.
 */
export function lockFields<TValues, TChoices>(
  fields: FormFields<TValues, TChoices>,
  locked: readonly string[],
): FormFields<TValues, TChoices> {
  if (locked.length === 0) return fields;
  type Render = (control: FieldControl<unknown, TValues>, page: PageContext<TChoices>) => ReactNode;
  return fields.map((field) => {
    const render = field.render as unknown as Render;
    const keeping = (control: FieldControl<unknown, TValues>): FieldControl<unknown, TValues> => ({
      ...control,
      setValues: (patch) =>
        control.setValues(
          Object.fromEntries(Object.entries(patch).filter(([key]) => !locked.includes(key))) as Partial<TValues>,
        ),
    });
    const own = locked.includes(field.id);
    return {
      ...field,
      render: ((control, page) => render({ ...keeping(control), ...(own && { disabled: true }) }, page)) as Render,
    };
  });
}

/**
 * The notice of the values that follow a transaction, at the top of a dialog.
 * @param message - what it says.
 */
export function lockedNotice(message: string): ReactNode {
  return <LockedFieldsNotice message={message} />;
}
